# Brand Matching 업데이트 안내

## 권장 운영 방식

1. `관리자페이지-실행.bat`를 실행합니다.
2. 관리자 페이지에서 사례와 썸네일을 수정합니다.
3. 메인 사이트에서 결과를 확인합니다.
4. 변경된 파일을 GitHub 저장소에 반영합니다.
5. Netlify가 공개용 파일만 자동으로 골라 사이트를 업데이트합니다.

관리자에서 사례를 변경하면 주로 다음 항목이 바뀝니다.

- `js/cases-data.js`
- `assets/uploads/`

이 파일들은 GitHub에 함께 반영해야 웹사이트에서도 변경 사항을 볼 수 있습니다.

## GitHub에 처음 올릴 때

GitHub에는 `Brand-Matching-Local` 폴더 전체를 저장소로 올리는 방식을 권장합니다.
`.gitignore` 설정에 따라 `dist`, 압축 파일, 임시 파일은 자동으로 제외됩니다.

관리자 페이지와 로컬 서버 파일도 GitHub에는 작업 원본과 백업 목적으로 보관할 수 있습니다.
Netlify는 `netlify.toml` 설정을 이용해 공개 파일만 배포하므로 관리자 페이지는 웹사이트에 포함되지 않습니다.

## Netlify에 처음 연결할 때

1. Netlify에서 **Add new site → Import an existing project**를 선택합니다.
2. GitHub 저장소를 연결합니다.
3. 저장소 자체가 `Brand-Matching-Local` 폴더라면 별도의 설정 변경 없이 배포합니다.
4. 상위 폴더 전체를 저장소로 연결했다면 **Base directory**를 `Brand-Matching-Local`로 지정합니다.

빌드 명령과 공개 폴더는 `netlify.toml`에 이미 설정되어 있습니다.

- 빌드 명령: `node scripts/build-public.mjs`
- 공개 폴더: `dist`

## 웹에 공개되지 않는 로컬 전용 파일

- `admin.html`
- `server.py`
- `관리자페이지-실행.bat`
- `css/admin.css`
- `js/admin.js`
- 로컬 안내 문서와 임시 파일

## 이후 업데이트

로컬 수정이 끝난 뒤 변경 내용을 GitHub에 반영하면 Netlify가 자동으로 새 버전을 배포합니다.
FTP 업로드용 압축 파일은 별도 호스팅에 수동 업로드해야 할 때만 사용하면 됩니다.

