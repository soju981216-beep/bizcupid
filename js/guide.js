const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function activateButton(button, selector) {
  $$(selector).forEach((item) => item.classList.toggle("active", item === button));
}

// 상단 가이드 탭
$$('[data-guide-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    const target = button.dataset.guideTab;
    $$('[data-guide-tab]').forEach((item) => item.setAttribute('aria-selected', String(item === button)));
    document.querySelector('#flow-panel').hidden = target !== 'flow';
    document.querySelector('#components-panel').hidden = target !== 'components';
  });
});

// Screen 1: 상하/좌우 레이아웃
$$('[data-layout]').forEach((button) => {
  button.addEventListener('click', () => {
    activateButton(button, '[data-layout]');
    const demo = document.querySelector('#layout-demo');
    demo.classList.toggle('vertical', button.dataset.layout === 'vertical');
    demo.classList.toggle('horizontal', button.dataset.layout === 'horizontal');
  });
});

// Screen 2: 모달 열기/닫기
const modalCard = document.querySelector('.modal-card');
const reopenModal = document.querySelector('.reopen-modal');
function closeModal() {
  modalCard.hidden = true;
  reopenModal.hidden = false;
}
document.querySelector('.modal-close').addEventListener('click', closeModal);
document.querySelector('.modal-confirm').addEventListener('click', closeModal);
reopenModal.addEventListener('click', () => {
  modalCard.hidden = false;
  reopenModal.hidden = true;
});

// Screen 3: 개인정보 수집 방식
const collectTemplates = {
  phone: `
    <h3>핸드폰 번호를 입력해주세요</h3>
    <p>설문 결과 확인을 위해 필요한 정보를 입력해주세요</p>
    <input type="tel" aria-label="핸드폰 번호" placeholder="010-0000-0000">
    <label class="consent-row"><input type="checkbox"> 개인정보 수집 및 이용에 동의합니다 (필수)</label>
    <button type="button" class="primary-action">다음</button>`,
  qr: `
    <h3>QR 바코드를 스캔해주세요</h3>
    <p>입장권의 QR 코드를 화면 중앙에 맞춰주세요</p>
    <div class="qr-scan">QR SCAN</div>
    <button type="button" class="secondary-action">직접 입력하기</button>`,
  visit: `
    <h3>방문 유형을 선택해주세요</h3>
    <p>가장 가까운 유형 하나를 선택해주세요</p>
    <div class="visit-types"><button type="button">일반 관람객</button><button type="button">바이어</button><button type="button">학생</button><button type="button">업계 관계자</button></div>
    <button type="button" class="primary-action">다음</button>`
};
const collectContent = document.querySelector('#collect-content');
function renderCollect(type) {
  collectContent.innerHTML = collectTemplates[type];
  $$('.visit-types button', collectContent).forEach((button) => button.addEventListener('click', () => {
    $$('.visit-types button', collectContent).forEach((item) => item.classList.toggle('selected', item === button));
  }));
}
$$('[data-collect]').forEach((button) => button.addEventListener('click', () => {
  activateButton(button, '[data-collect]');
  renderCollect(button.dataset.collect);
}));
renderCollect('phone');

// Screen 4: 선택지 개수와 선택 상태
const optionLabels = ['가구/가전', '리빙', '패션', '뷰티', '식품', '자동차', '교육', '기타'];
const optionGrid = document.querySelector('#option-grid');
function renderOptions(count) {
  optionGrid.dataset.count = String(count);
  optionGrid.innerHTML = optionLabels.slice(0, count).map((label) => `<button type="button">${label}</button>`).join('');
  $$('button', optionGrid).forEach((button) => button.addEventListener('click', () => {
    $$('button', optionGrid).forEach((item) => item.classList.toggle('selected', item === button));
  }));
}
$$('[data-count]').forEach((button) => button.addEventListener('click', () => {
  activateButton(button, '[data-count]');
  renderOptions(Number(button.dataset.count));
}));
renderOptions(4);

// Screen 5: 진행 인디케이터와 카드 선택
const questionIndicator = document.querySelector('#question-indicator');
function renderIndicator(type) {
  questionIndicator.className = type === 'bar' ? 'bar-indicator' : 'circle-indicator';
  questionIndicator.innerHTML = type === 'bar' ? '<i><span></span></i><b>3/8</b>' : '<b>3/8</b>';
}
$$('[data-indicator]').forEach((button) => button.addEventListener('click', () => {
  activateButton(button, '[data-indicator]');
  renderIndicator(button.dataset.indicator);
}));
$$('#style-grid button').forEach((button) => button.addEventListener('click', () => {
  $$('#style-grid button').forEach((item) => item.classList.toggle('selected', item === button));
}));
renderIndicator('bar');

// Screen 7: 자동 진행률과 표시 방식
const analysisProgress = document.querySelector('#analysis-progress');
const componentProgress = document.querySelector('#component-progress');
let analysisType = 'bar';
let progress = 1;
function renderAnalysisProgress() {
  if (analysisType === 'bar') {
    analysisProgress.innerHTML = `<div class="analysis-bar"><span style="width:${progress}%"></span></div><div class="analysis-percent">${progress}%</div>`;
  } else {
    analysisProgress.innerHTML = `<div class="analysis-ring" style="--value:${progress}%"><b>${progress}%</b></div>`;
  }
  componentProgress.textContent = `${progress}%`;
  componentProgress.closest('.spec-ring').style.background = `conic-gradient(#111 ${progress}%,#e5e7eb 0)`;
}
$$('[data-analysis]').forEach((button) => button.addEventListener('click', () => {
  activateButton(button, '[data-analysis]');
  analysisType = button.dataset.analysis;
  renderAnalysisProgress();
}));
setInterval(() => {
  progress = progress >= 100 ? 1 : progress + 1;
  renderAnalysisProgress();
}, 90);
renderAnalysisProgress();

// Screen 8: 홈 이동 카운트다운 데모
const homeCountdown = document.querySelector('#home-countdown');
let countdown = 5;
function resetCountdown() {
  countdown = 5;
  homeCountdown.textContent = countdown;
}
setInterval(() => {
  countdown -= 1;
  if (countdown < 0) resetCountdown();
  else homeCountdown.textContent = countdown;
}, 1000);
document.querySelector('#home-now').addEventListener('click', resetCountdown);

// Shared header: keep the guide page's mobile navigation identical to the main page.
const guideMenuButton = document.querySelector('.menu-toggle');
const guideMainNav = document.querySelector('.main-nav');
const guideSiteHeader = document.querySelector('.site-header');

function updateGuideHeaderSize() {
  guideSiteHeader.classList.toggle('is-compact', window.scrollY > 32);
}

window.addEventListener('scroll', updateGuideHeaderSize, { passive: true });
updateGuideHeaderSize();

if (guideMenuButton && guideMainNav) {
  guideMenuButton.addEventListener('click', () => {
    const isOpen = guideMainNav.classList.toggle('open');
    guideMenuButton.classList.toggle('open', isOpen);
    guideMenuButton.setAttribute('aria-expanded', String(isOpen));
  });

  guideMainNav.addEventListener('click', (event) => {
    if (!event.target.closest('a')) return;
    guideMainNav.classList.remove('open');
    guideMenuButton.classList.remove('open');
    guideMenuButton.setAttribute('aria-expanded', 'false');
  });
}
