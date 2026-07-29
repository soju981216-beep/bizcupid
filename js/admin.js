const form = document.querySelector('#case-form');
const editId = document.querySelector('#edit-id');
const thumbnailInput = document.querySelector('#thumbnail');
const thumbnailPreview = document.querySelector('#thumbnail-preview');
const uploadPlaceholder = document.querySelector('#upload-placeholder');
const cropStage = document.querySelector('#crop-stage');
const cropControls = document.querySelector('#crop-controls');
const cropGuide = document.querySelector('#crop-guide');
const cropZoom = document.querySelector('#crop-zoom');
const chooseImage = document.querySelector('#choose-image');
const resetCropButton = document.querySelector('#reset-crop');
const dateInput = document.querySelector('#work-date');
const categorySelect = document.querySelector('#category');
const newTagField = document.querySelector('#new-tag-field');
const newTagInput = document.querySelector('#new-tag');
const exhibitionInput = document.querySelector('#exhibition');
const serviceInput = document.querySelector('#service');
const urlInput = document.querySelector('#case-url');
const message = document.querySelector('#form-message');
const submitButton = document.querySelector('#submit-button');
const cancelEdit = document.querySelector('#cancel-edit');
const formTitle = document.querySelector('#form-title');
const list = document.querySelector('#admin-case-list');
const count = document.querySelector('#case-count');
const tagList = document.querySelector('#admin-tag-list');
const tagRenameForm = document.querySelector('#tag-rename-form');
const tagRenameSelect = document.querySelector('#tag-rename-select');
const tagRenameInput = document.querySelector('#tag-rename-input');
const tagRenameButton = document.querySelector('#tag-rename-button');
const tagRenameMessage = document.querySelector('#tag-rename-message');
const serverNotice = document.querySelector('#server-notice');
const ftpExportButton = document.querySelector('#ftp-export-button');
const ftpExportMessage = document.querySelector('#ftp-export-message');
let state = window.BRAND_MATCHING_DATA || { tags: [], cases: [] };
let cropState = { zoom: 1, x: 0, y: 0, loaded: false, dirty: false, objectUrl: '' };
let dragState = null;

function escapeHtml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
}

function tagLabel(id) {
  return state.tags.find((tag) => tag.id === id)?.label || id;
}

function renderCategories(selected = '') {
  categorySelect.innerHTML = '<option value="">유형을 선택하세요</option>' + state.tags.map((tag) => `<option value="${escapeHtml(tag.id)}">${escapeHtml(tag.label)}</option>`).join('') + '<option value="__new__">+ 새 유형 추가</option>';
  categorySelect.value = selected;
  syncNewTagField();
}

function syncNewTagField() {
  const isNew = categorySelect.value === '__new__';
  newTagField.hidden = !isNew;
  newTagInput.required = isNew;
}

function renderList() {
  const cases = [...state.cases].sort((a, b) => b.date.localeCompare(a.date));
  count.textContent = `총 ${cases.length}개`;
  list.innerHTML = cases.map((item) => `<article class="admin-case">
    <img src="${escapeHtml(item.thumbnail)}" alt="">
    <div class="admin-case-copy"><small>${escapeHtml(item.date.replace('-', '.'))} · ${escapeHtml(tagLabel(item.category))}</small><strong>${escapeHtml(item.exhibition)}</strong><span>${escapeHtml(item.service)}</span></div>
    <div class="case-actions"><button type="button" data-edit="${escapeHtml(item.id)}">수정</button><button class="delete" type="button" data-delete="${escapeHtml(item.id)}">삭제</button></div>
  </article>`).join('') || '<p class="empty-admin">등록된 제작 사례가 없습니다.</p>';
}

function renderTags() {
  tagList.innerHTML = state.tags.map((tag) => {
    const usage = state.cases.filter((item) => item.category === tag.id).length;
    const isCustom = tag.id.startsWith('custom-');
    if (!isCustom) return `<span class="admin-tag locked">${escapeHtml(tag.label)} <em>기본</em></span>`;
    const title = usage ? `사용 중인 사례 ${usage}개를 먼저 삭제하거나 다른 유형으로 변경해주세요.` : '유형 삭제';
    return `<span class="admin-tag">${escapeHtml(tag.label)} <button type="button" data-delete-tag="${escapeHtml(tag.id)}" title="${escapeHtml(title)}" aria-label="${escapeHtml(tag.label)} 유형 삭제">×</button></span>`;
  }).join('');
  renderTagRenameOptions();
}

function renderTagRenameOptions() {
  const previousSelection = tagRenameSelect.value;
  tagRenameSelect.innerHTML = state.tags.map((tag) => `<option value="${escapeHtml(tag.id)}">${escapeHtml(tag.label)}</option>`).join('');
  tagRenameSelect.value = state.tags.some((tag) => tag.id === previousSelection)
    ? previousSelection
    : (state.tags[0]?.id || '');
  syncTagRenameInput();
  tagRenameButton.disabled = state.tags.length === 0;
}

function syncTagRenameInput() {
  const selectedTag = state.tags.find((tag) => tag.id === tagRenameSelect.value);
  tagRenameInput.value = selectedTag?.label || '';
  tagRenameInput.disabled = !selectedTag;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cropMetrics() {
  const stageWidth = cropStage.clientWidth;
  const stageHeight = cropStage.clientHeight;
  const naturalWidth = thumbnailPreview.naturalWidth;
  const naturalHeight = thumbnailPreview.naturalHeight;
  const baseScale = Math.max(stageWidth / naturalWidth, stageHeight / naturalHeight);
  const scale = baseScale * cropState.zoom;
  const imageWidth = naturalWidth * scale;
  const imageHeight = naturalHeight * scale;
  return { stageWidth, stageHeight, scale, imageWidth, imageHeight };
}

function updateCropPreview() {
  if (!cropState.loaded) return;
  const metrics = cropMetrics();
  const maxX = Math.max(0, (metrics.imageWidth - metrics.stageWidth) / 2);
  const maxY = Math.max(0, (metrics.imageHeight - metrics.stageHeight) / 2);
  cropState.x = clamp(cropState.x, -maxX, maxX);
  cropState.y = clamp(cropState.y, -maxY, maxY);
  thumbnailPreview.style.width = `${metrics.imageWidth}px`;
  thumbnailPreview.style.height = `${metrics.imageHeight}px`;
  thumbnailPreview.style.left = `${(metrics.stageWidth - metrics.imageWidth) / 2 + cropState.x}px`;
  thumbnailPreview.style.top = `${(metrics.stageHeight - metrics.imageHeight) / 2 + cropState.y}px`;
}

function showPreview(src, dirty = false) {
  cropState.loaded = false;
  cropState.dirty = dirty;
  cropState.zoom = 1;
  cropState.x = 0;
  cropState.y = 0;
  cropZoom.value = '1';
  thumbnailPreview.onload = () => {
    cropState.loaded = true;
    cropStage.classList.remove('empty');
    cropControls.hidden = false;
    cropGuide.hidden = false;
    updateCropPreview();
  };
  thumbnailPreview.src = src;
  thumbnailPreview.hidden = false;
  uploadPlaceholder.hidden = true;
}

function resetForm() {
  if (cropState.objectUrl) URL.revokeObjectURL(cropState.objectUrl);
  form.reset();
  editId.value = '';
  thumbnailPreview.hidden = true;
  thumbnailPreview.removeAttribute('src');
  thumbnailPreview.removeAttribute('style');
  uploadPlaceholder.hidden = false;
  cropControls.hidden = true;
  cropGuide.hidden = true;
  cropStage.classList.add('empty');
  cropState = { zoom: 1, x: 0, y: 0, loaded: false, dirty: false, objectUrl: '' };
  newTagField.hidden = true;
  newTagInput.required = false;
  formTitle.textContent = '사례 등록';
  submitButton.textContent = '사례 등록하기';
  cancelEdit.hidden = true;
  message.textContent = '';
  message.classList.remove('error');
  renderCategories();
}

function croppedThumbnailPayload(file) {
  if (!file && !cropState.dirty) return null;
  if (!cropState.loaded) throw new Error('썸네일 이미지를 불러오는 중입니다. 잠시 후 다시 시도해주세요.');
  const metrics = cropMetrics();
  const imageLeft = (metrics.stageWidth - metrics.imageWidth) / 2 + cropState.x;
  const imageTop = (metrics.stageHeight - metrics.imageHeight) / 2 + cropState.y;
  const sourceX = Math.max(0, -imageLeft / metrics.scale);
  const sourceY = Math.max(0, -imageTop / metrics.scale);
  const sourceWidth = metrics.stageWidth / metrics.scale;
  const sourceHeight = metrics.stageHeight / metrics.scale;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = Math.round(1200 * 350 / 566.67);
  const context = canvas.getContext('2d');
  context.drawImage(thumbnailPreview, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
  return { name: 'cropped-thumbnail.jpg', type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.9) };
}

async function loadServerState() {
  if (location.protocol === 'file:') {
    serverNotice.hidden = false;
    renderCategories();
    renderTags();
    renderList();
    return;
  }
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    state = await response.json();
  } catch {
    serverNotice.hidden = false;
  }
  renderCategories();
  renderTags();
  renderList();
}

categorySelect.addEventListener('change', () => {
  syncNewTagField();
  if (categorySelect.value === '__new__') newTagInput.focus();
});

tagRenameSelect.addEventListener('change', () => {
  syncTagRenameInput();
  tagRenameMessage.textContent = '';
  tagRenameMessage.classList.remove('error');
});

tagRenameForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (location.protocol === 'file:') {
    tagRenameMessage.textContent = '관리자페이지-실행.bat으로 관리자 페이지를 열어주세요.';
    tagRenameMessage.classList.add('error');
    return;
  }
  const tagId = tagRenameSelect.value;
  const label = tagRenameInput.value.trim();
  if (!tagId || !label) {
    tagRenameMessage.textContent = '수정할 유형과 새 이름을 입력해주세요.';
    tagRenameMessage.classList.add('error');
    return;
  }
  tagRenameButton.disabled = true;
  tagRenameMessage.textContent = '이름을 저장하는 중입니다...';
  tagRenameMessage.classList.remove('error');
  try {
    const response = await fetch(`/api/tags/${encodeURIComponent(tagId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '유형 이름을 수정하지 못했습니다.');
    state = result;
    renderCategories(categorySelect.value);
    renderTags();
    renderList();
    tagRenameSelect.value = tagId;
    syncTagRenameInput();
    tagRenameMessage.textContent = '유형 이름을 수정했습니다.';
  } catch (error) {
    tagRenameMessage.textContent = error.message;
    tagRenameMessage.classList.add('error');
  } finally {
    tagRenameButton.disabled = state.tags.length === 0;
  }
});

thumbnailInput.addEventListener('change', () => {
  const file = thumbnailInput.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    message.textContent = '썸네일은 8MB 이하 이미지를 선택해주세요.';
    message.classList.add('error');
    thumbnailInput.value = '';
    return;
  }
  if (cropState.objectUrl) URL.revokeObjectURL(cropState.objectUrl);
  cropState.objectUrl = URL.createObjectURL(file);
  showPreview(cropState.objectUrl, true);
});

chooseImage.addEventListener('click', () => thumbnailInput.click());
cropStage.addEventListener('click', () => {
  if (!cropState.loaded) thumbnailInput.click();
});
cropStage.addEventListener('keydown', (event) => {
  if (!cropState.loaded && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    thumbnailInput.click();
  }
});
cropZoom.addEventListener('input', () => {
  cropState.zoom = Number(cropZoom.value);
  cropState.dirty = true;
  updateCropPreview();
});
resetCropButton.addEventListener('click', () => {
  cropState.zoom = 1;
  cropState.x = 0;
  cropState.y = 0;
  cropState.dirty = true;
  cropZoom.value = '1';
  updateCropPreview();
});
cropStage.addEventListener('pointerdown', (event) => {
  if (!cropState.loaded) return;
  event.preventDefault();
  cropStage.setPointerCapture(event.pointerId);
  cropStage.classList.add('dragging');
  dragState = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, cropX: cropState.x, cropY: cropState.y };
});
cropStage.addEventListener('pointermove', (event) => {
  if (!dragState || dragState.pointerId !== event.pointerId) return;
  cropState.x = dragState.cropX + event.clientX - dragState.startX;
  cropState.y = dragState.cropY + event.clientY - dragState.startY;
  cropState.dirty = true;
  updateCropPreview();
});
function finishCropDrag(event) {
  if (!dragState || dragState.pointerId !== event.pointerId) return;
  dragState = null;
  cropStage.classList.remove('dragging');
}
cropStage.addEventListener('pointerup', finishCropDrag);
cropStage.addEventListener('pointercancel', finishCropDrag);
window.addEventListener('resize', updateCropPreview);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (location.protocol === 'file:') {
    message.textContent = '관리자페이지-실행.bat으로 관리자 페이지를 열어주세요.';
    message.classList.add('error');
    return;
  }
  const isEditing = Boolean(editId.value);
  if (!isEditing && !thumbnailInput.files[0]) {
    message.textContent = '리스트 썸네일을 선택해주세요.';
    message.classList.add('error');
    return;
  }

  submitButton.disabled = true;
  message.textContent = '저장 중입니다...';
  message.classList.remove('error');
  try {
    const payload = {
      date: dateInput.value,
      category: categorySelect.value === '__new__' ? '' : categorySelect.value,
      newTag: categorySelect.value === '__new__' ? newTagInput.value.trim() : '',
      exhibition: exhibitionInput.value.trim(),
      service: serviceInput.value.trim(),
      url: urlInput.value.trim(),
      thumbnail: croppedThumbnailPayload(thumbnailInput.files[0])
    };
    const endpoint = isEditing ? `/api/cases/${encodeURIComponent(editId.value)}` : '/api/cases';
    const response = await fetch(endpoint, { method: isEditing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '저장하지 못했습니다.');
    state = result;
    resetForm();
    renderTags();
    renderList();
    message.textContent = isEditing ? '사례를 수정했습니다.' : '새 사례를 등록했습니다.';
  } catch (error) {
    message.textContent = error.message;
    message.classList.add('error');
  } finally {
    submitButton.disabled = false;
  }
});

list.addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit]');
  const deleteButton = event.target.closest('[data-delete]');
  if (editButton) {
    const item = state.cases.find((entry) => entry.id === editButton.dataset.edit);
    if (!item) return;
    editId.value = item.id;
    dateInput.value = item.date;
    renderCategories(item.category);
    exhibitionInput.value = item.exhibition;
    serviceInput.value = item.service;
    urlInput.value = item.url || '';
    showPreview(item.thumbnail, false);
    formTitle.textContent = '사례 수정';
    submitButton.textContent = '수정 내용 저장하기';
    cancelEdit.hidden = false;
    message.textContent = '썸네일을 바꾸려면 새 이미지를 선택하세요.';
    document.querySelector('.form-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (deleteButton) {
    const item = state.cases.find((entry) => entry.id === deleteButton.dataset.delete);
    if (!item || !confirm(`“${item.exhibition}” 사례를 삭제할까요?`)) return;
    try {
      const response = await fetch(`/api/cases/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '삭제하지 못했습니다.');
      state = result;
      if (editId.value === item.id) resetForm();
      renderCategories(categorySelect.value);
      renderTags();
      renderList();
    } catch (error) {
      message.textContent = error.message;
      message.classList.add('error');
    }
  }
});

tagList.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete-tag]');
  if (!button) return;
  const tag = state.tags.find((item) => item.id === button.dataset.deleteTag);
  if (!tag || !confirm(`“${tag.label}” 유형을 삭제할까요?`)) return;
  try {
    const response = await fetch(`/api/tags/${encodeURIComponent(tag.id)}`, { method: 'DELETE' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '유형을 삭제하지 못했습니다.');
    state = result;
    renderCategories();
    renderTags();
    renderList();
    message.textContent = '유형을 삭제했습니다.';
    message.classList.remove('error');
  } catch (error) {
    message.textContent = error.message;
    message.classList.add('error');
  }
});

ftpExportButton.addEventListener('click', async () => {
  if (location.protocol === 'file:') {
    ftpExportMessage.textContent = '관리자페이지-실행.bat으로 관리자 페이지를 연 뒤 다시 시도해주세요.';
    ftpExportMessage.className = 'error';
    return;
  }
  ftpExportButton.disabled = true;
  ftpExportMessage.textContent = 'FTP 업데이트 파일을 만드는 중입니다...';
  ftpExportMessage.className = '';
  try {
    const response = await fetch('/api/export', { cache: 'no-store' });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || '파일을 만들지 못했습니다.');
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const filename = disposition.match(/filename="([^"]+)"/)?.[1] || 'Brand-Matching-FTP-Update.zip';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
    ftpExportMessage.textContent = 'ZIP 파일을 다운로드했습니다.';
    ftpExportMessage.className = 'success';
  } catch (error) {
    ftpExportMessage.textContent = error.message;
    ftpExportMessage.className = 'error';
  } finally {
    ftpExportButton.disabled = false;
  }
});

cancelEdit.addEventListener('click', resetForm);
loadServerState();
