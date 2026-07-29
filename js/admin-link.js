(() => {
  const adminLinks = [...document.querySelectorAll("[data-admin-login]")];
  if (!adminLinks.length) return;

  function isPrivateNetworkHost(hostname) {
    if (hostname === "localhost" || hostname === "::1" || hostname.startsWith("127.")) return true;
    if (hostname.startsWith("10.") || hostname.startsWith("192.168.")) return true;
    const match = hostname.match(/^172\.(\d{1,2})\./);
    return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31);
  }

  const isLocalAdminAvailable =
    location.protocol === "http:" && isPrivateNetworkHost(location.hostname);

  adminLinks.forEach((adminLink) => {
    if (isLocalAdminAvailable) {
      adminLink.href = "admin.html";
      return;
    }

    adminLink.href = "#";
    adminLink.setAttribute("aria-label", "관리자 로그인 · 사내 네트워크 전용");
    adminLink.addEventListener("click", (event) => {
      event.preventDefault();
      const message = location.protocol === "file:"
        ? "관리자 로그인을 사용하려면 관리자페이지-실행.bat을 먼저 실행해주세요."
        : "관리자 페이지는 사내 네트워크의 공유 주소에서만 접속할 수 있습니다.";
      window.alert(message);
    });
  });
})();
