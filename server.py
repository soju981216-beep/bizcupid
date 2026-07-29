from __future__ import annotations

import base64
import binascii
import hmac
import io
import json
import os
import re
import secrets
import socket
import string
import sys
import threading
import uuid
import webbrowser
import zipfile
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent
DATA_FILE = ROOT / "js" / "cases-data.js"
UPLOAD_DIR = ROOT / "assets" / "uploads"
PASSWORD_FILE = ROOT / ".admin-password"
DATA_PREFIX = "window.BRAND_MATCHING_DATA = "
MAX_BODY = 12 * 1024 * 1024
ADMIN_USER = "admin"
ADMIN_PASSWORD = ""
STATE_LOCK = threading.RLock()


def load_admin_password() -> str:
    environment_password = os.environ.get("BRAND_MATCHING_ADMIN_PASSWORD", "").strip()
    if environment_password:
        return environment_password
    if PASSWORD_FILE.exists():
        saved_password = PASSWORD_FILE.read_text(encoding="utf-8").strip()
        if saved_password:
            return saved_password
    alphabet = string.ascii_letters + string.digits
    password = "".join(secrets.choice(alphabet) for _ in range(10))
    PASSWORD_FILE.write_text(password + "\n", encoding="utf-8")
    try:
        PASSWORD_FILE.chmod(0o600)
    except OSError:
        pass
    return password


def find_lan_ip() -> str:
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("8.8.8.8", 80))
        address = probe.getsockname()[0]
        if address and not address.startswith("127."):
            return address
    except OSError:
        pass
    finally:
        probe.close()

    try:
        addresses = socket.gethostbyname_ex(socket.gethostname())[2]
        return next(address for address in addresses if not address.startswith("127."))
    except (OSError, StopIteration):
        return "내부-IP-확인필요"


def read_state() -> dict:
    text = DATA_FILE.read_text(encoding="utf-8").strip()
    if not text.startswith(DATA_PREFIX):
        raise ValueError("사례 데이터 형식이 올바르지 않습니다.")
    payload = text[len(DATA_PREFIX):]
    if payload.endswith(";"):
        payload = payload[:-1]
    return json.loads(payload)


def write_state(state: dict) -> None:
    content = DATA_PREFIX + json.dumps(state, ensure_ascii=False, indent=2) + ";\n"
    temporary = DATA_FILE.with_suffix(".tmp")
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(DATA_FILE)


def build_ftp_export() -> tuple[bytes, str]:
    output = io.BytesIO()
    current_uploads = []
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.write(DATA_FILE, "js/cases-data.js")
        if UPLOAD_DIR.exists():
            for path in sorted(UPLOAD_DIR.rglob("*")):
                if path.is_file():
                    relative = path.relative_to(ROOT).as_posix()
                    current_uploads.append(relative)
                    archive.write(path, relative)
        if not current_uploads:
            archive.writestr("assets/uploads/.keep", "")
        guide = """Brand Matching FTP 업데이트 안내

1. 이 ZIP 파일의 압축을 해제합니다.
2. 압축 안의 js 폴더와 assets 폴더를 FTP 웹사이트 최상위 폴더에 업로드합니다.
3. 같은 이름의 파일이 있으면 덮어쓰기를 선택합니다.
4. 웹사이트에서 강력 새로고침 후 제작 사례 목록을 확인합니다.

포함 내용
- js/cases-data.js: 최신 사례와 유형 정보
- assets/uploads/: 관리자에서 업로드한 썸네일

주의
- 이 ZIP은 사례 목록 업데이트용입니다. 디자인이나 기능 파일 전체는 포함하지 않습니다.
- FTP 서버에 남은 미사용 썸네일은 자동 삭제되지 않습니다.
"""
        archive.writestr("FTP-업로드-안내.txt", guide.encode("utf-8-sig"))
        upload_list = "\n".join(current_uploads) if current_uploads else "현재 업로드 썸네일 없음"
        archive.writestr("FTP-현재-썸네일-목록.txt", upload_list.encode("utf-8-sig"))
    timestamp = datetime.now().strftime("%Y%m%d-%H%M")
    return output.getvalue(), f"Brand-Matching-FTP-Update-{timestamp}.zip"


def save_thumbnail(payload: dict | None) -> str | None:
    if not payload:
        return None
    data_url = str(payload.get("data", ""))
    match = re.fullmatch(r"data:image/(png|jpeg|webp|gif);base64,(.+)", data_url, re.DOTALL)
    if not match:
        raise ValueError("PNG, JPG, WEBP 또는 GIF 이미지만 업로드할 수 있습니다.")
    extension = "jpg" if match.group(1) == "jpeg" else match.group(1)
    raw = base64.b64decode(match.group(2), validate=True)
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("썸네일은 8MB 이하만 업로드할 수 있습니다.")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"case-{uuid.uuid4().hex[:12]}.{extension}"
    (UPLOAD_DIR / filename).write_bytes(raw)
    return f"assets/uploads/{filename}"


def remove_uploaded_thumbnail(path: str) -> None:
    if not path.startswith("assets/uploads/"):
        return
    target = (ROOT / path).resolve()
    if UPLOAD_DIR.resolve() in target.parents and target.exists():
        target.unlink()


def resolve_category(state: dict, category: str, new_tag: str) -> str:
    if new_tag:
        label = new_tag.strip()[:30]
        if not label:
            raise ValueError("새 유형 이름을 입력해주세요.")
        existing = next((tag for tag in state["tags"] if tag["label"].casefold() == label.casefold()), None)
        if existing:
            return existing["id"]
        tag_id = f"custom-{uuid.uuid4().hex[:8]}"
        state["tags"].append({"id": tag_id, "label": label})
        return tag_id
    if not any(tag["id"] == category for tag in state["tags"]):
        raise ValueError("유형 태그를 선택해주세요.")
    return category


def validate_fields(payload: dict) -> None:
    if not re.fullmatch(r"\d{4}-\d{2}", str(payload.get("date", ""))):
        raise ValueError("작업 날짜를 선택해주세요.")
    if not str(payload.get("exhibition", "")).strip():
        raise ValueError("전시회 이름을 입력해주세요.")
    if not str(payload.get("service", "")).strip():
        raise ValueError("서비스 명칭을 입력해주세요.")
    url = str(payload.get("url", "")).strip()
    if url and urlparse(url).scheme not in {"http", "https"}:
        raise ValueError("연결 링크는 http 또는 https 주소로 입력해주세요.")


class AdminHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def request_path(self) -> str:
        return urlparse(self.path).path

    def requires_admin_auth(self) -> bool:
        path = self.request_path()
        return (
            path == "/admin.html"
            or path == "/css/admin.css"
            or path == "/js/admin.js"
            or path.startswith("/api/")
        )

    def is_authorized(self) -> bool:
        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Basic "):
            return False
        try:
            decoded = base64.b64decode(authorization[6:], validate=True).decode("utf-8")
            username, password = decoded.split(":", 1)
        except (ValueError, UnicodeDecodeError, binascii.Error):
            return False
        return (
            hmac.compare_digest(username, ADMIN_USER)
            and hmac.compare_digest(password, ADMIN_PASSWORD)
        )

    def require_admin_auth(self) -> bool:
        if not self.requires_admin_auth() or self.is_authorized():
            return True
        body = "관리자 아이디와 비밀번호가 필요합니다.".encode("utf-8")
        self.send_response(HTTPStatus.UNAUTHORIZED)
        self.send_header("WWW-Authenticate", 'Basic realm="Brand Matching Admin", charset="UTF-8"')
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        return False

    def json_response(self, payload: dict, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY:
            raise ValueError("업로드 데이터 크기가 올바르지 않습니다.")
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self) -> None:
        if not self.require_admin_auth():
            return
        path = self.request_path()
        if path == "/api/export":
            try:
                with STATE_LOCK:
                    body, filename = build_ftp_export()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/zip")
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as error:
                self.json_response({"error": f"FTP 업데이트 파일 생성 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        if path == "/api/state":
            try:
                with STATE_LOCK:
                    state = read_state()
                self.json_response(state)
            except Exception as error:
                self.json_response({"error": str(error)}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        super().do_GET()

    def do_POST(self) -> None:
        if not self.require_admin_auth():
            return
        if self.request_path() != "/api/cases":
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        try:
            payload = self.read_json()
            validate_fields(payload)
            with STATE_LOCK:
                state = read_state()
                category = resolve_category(state, str(payload.get("category", "")), str(payload.get("newTag", "")))
                thumbnail = save_thumbnail(payload.get("thumbnail"))
                if not thumbnail:
                    raise ValueError("리스트 썸네일을 선택해주세요.")
                state["cases"].append({
                    "id": f"case-{uuid.uuid4().hex[:10]}",
                    "thumbnail": thumbnail,
                    "date": payload["date"],
                    "category": category,
                    "exhibition": str(payload["exhibition"]).strip()[:80],
                    "service": str(payload["service"]).strip()[:100],
                    "url": str(payload.get("url", "")).strip(),
                })
                write_state(state)
            self.json_response(state, HTTPStatus.CREATED)
        except (ValueError, json.JSONDecodeError, binascii.Error) as error:
            self.json_response({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception as error:
            self.json_response({"error": f"저장 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PUT(self) -> None:
        if not self.require_admin_auth():
            return
        path = self.request_path()
        tag_match = re.fullmatch(r"/api/tags/([^/]+)", path)
        if tag_match:
            try:
                tag_id = unquote(tag_match.group(1))
                payload = self.read_json()
                label = str(payload.get("label", "")).strip()[:30]
                if not label:
                    raise ValueError("새 유형 이름을 입력해주세요.")
                with STATE_LOCK:
                    state = read_state()
                    tag = next((entry for entry in state["tags"] if entry["id"] == tag_id), None)
                    if not tag:
                        self.json_response({"error": "유형을 찾을 수 없습니다."}, HTTPStatus.NOT_FOUND)
                        return
                    duplicate = next((
                        entry for entry in state["tags"]
                        if entry["id"] != tag_id and entry["label"].casefold() == label.casefold()
                    ), None)
                    if duplicate:
                        self.json_response({"error": "같은 이름의 유형이 이미 있습니다."}, HTTPStatus.CONFLICT)
                        return
                    tag["label"] = label
                    write_state(state)
                self.json_response(state)
            except (ValueError, json.JSONDecodeError) as error:
                self.json_response({"error": str(error)}, HTTPStatus.BAD_REQUEST)
            except Exception as error:
                self.json_response({"error": f"유형 이름 수정 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return

        match = re.fullmatch(r"/api/cases/([^/]+)", path)
        if not match:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        try:
            case_id = unquote(match.group(1))
            payload = self.read_json()
            validate_fields(payload)
            with STATE_LOCK:
                state = read_state()
                item = next((entry for entry in state["cases"] if entry["id"] == case_id), None)
                if not item:
                    self.json_response({"error": "사례를 찾을 수 없습니다."}, HTTPStatus.NOT_FOUND)
                    return
                category = resolve_category(state, str(payload.get("category", "")), str(payload.get("newTag", "")))
                new_thumbnail = save_thumbnail(payload.get("thumbnail"))
                if new_thumbnail:
                    remove_uploaded_thumbnail(item.get("thumbnail", ""))
                    item["thumbnail"] = new_thumbnail
                item.update({
                    "date": payload["date"],
                    "category": category,
                    "exhibition": str(payload["exhibition"]).strip()[:80],
                    "service": str(payload["service"]).strip()[:100],
                    "url": str(payload.get("url", "")).strip(),
                })
                write_state(state)
            self.json_response(state)
        except (ValueError, json.JSONDecodeError, binascii.Error) as error:
            self.json_response({"error": str(error)}, HTTPStatus.BAD_REQUEST)
        except Exception as error:
            self.json_response({"error": f"수정 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_DELETE(self) -> None:
        if not self.require_admin_auth():
            return
        path = self.request_path()
        tag_match = re.fullmatch(r"/api/tags/([^/]+)", path)
        if tag_match:
            try:
                tag_id = unquote(tag_match.group(1))
                if not tag_id.startswith("custom-"):
                    self.json_response({"error": "기본 유형은 삭제할 수 없습니다."}, HTTPStatus.BAD_REQUEST)
                    return
                with STATE_LOCK:
                    state = read_state()
                    tag = next((entry for entry in state["tags"] if entry["id"] == tag_id), None)
                    if not tag:
                        self.json_response({"error": "유형을 찾을 수 없습니다."}, HTTPStatus.NOT_FOUND)
                        return
                    usage = sum(1 for entry in state["cases"] if entry["category"] == tag_id)
                    if usage:
                        self.json_response({"error": f"이 유형을 사용하는 사례가 {usage}개 있습니다. 사례를 먼저 삭제하거나 다른 유형으로 변경해주세요."}, HTTPStatus.CONFLICT)
                        return
                    state["tags"] = [entry for entry in state["tags"] if entry["id"] != tag_id]
                    write_state(state)
                self.json_response(state)
            except Exception as error:
                self.json_response({"error": f"유형 삭제 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return

        match = re.fullmatch(r"/api/cases/([^/]+)", path)
        if not match:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        try:
            case_id = unquote(match.group(1))
            with STATE_LOCK:
                state = read_state()
                item = next((entry for entry in state["cases"] if entry["id"] == case_id), None)
                if not item:
                    self.json_response({"error": "사례를 찾을 수 없습니다."}, HTTPStatus.NOT_FOUND)
                    return
                state["cases"] = [entry for entry in state["cases"] if entry["id"] != case_id]
                remove_uploaded_thumbnail(item.get("thumbnail", ""))
                write_state(state)
            self.json_response(state)
        except Exception as error:
            self.json_response({"error": f"삭제 중 오류가 발생했습니다: {error}"}, HTTPStatus.INTERNAL_SERVER_ERROR)


if __name__ == "__main__":
    ADMIN_PASSWORD = load_admin_password()
    address = "0.0.0.0"
    port = 8765
    server = ThreadingHTTPServer((address, port), AdminHandler)
    local_url = f"http://127.0.0.1:{port}/admin.html"
    lan_url = f"http://{find_lan_ip()}:{port}/admin.html"
    print("")
    print("Brand Matching 사내 관리자 페이지")
    print(f"- 이 컴퓨터: {local_url}")
    print(f"- 사내 공유 주소: {lan_url}")
    print(f"- 아이디: {ADMIN_USER}")
    print(f"- 비밀번호: {ADMIN_PASSWORD}")
    print("")
    print("같은 Wi-Fi 또는 사내 네트워크에서만 공유하세요.")
    print("Windows 보안 알림이 뜨면 '개인 네트워크'만 허용하세요.")
    print("종료하려면 이 창에서 Ctrl+C를 누르세요.")
    if "--no-open" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(local_url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n관리자 페이지를 종료합니다.")
    finally:
        server.server_close()
