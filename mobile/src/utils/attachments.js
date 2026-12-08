export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_RECORDING_SECONDS = 120;

export const ALLOWED_ATTACHMENT_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'audio/x-m4a',
  'audio/aac',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip'
];

export const DOCUMENT_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.mp3,.wav,.ogg,.m4a,.aac,.webm';

const EXT_TO_TYPE = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  webm: 'audio/webm'
};

export const formatFileSize = (bytes) => {
  if (typeof bytes === 'string') return bytes;
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.0', '')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.0', '')} MB`;
};

export const formatDuration = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const resolveAttachmentType = (file) => {
  const rawType = (file?.type || '').split(';')[0].trim().toLowerCase();
  if (rawType && ALLOWED_ATTACHMENT_TYPES.includes(rawType)) {
    return rawType;
  }
  const ext = (file?.name || '').split('.').pop()?.toLowerCase();
  return (ext && EXT_TO_TYPE[ext]) || null;
};

export const readFileAsDataUrl = (blobOrFile) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler o arquivo.'));
    reader.readAsDataURL(blobOrFile);
  });

const withMime = (dataUrl, mime) => dataUrl.replace(/^data:[^,]*,/, `data:${mime};base64,`);

export async function documentFileToAttachment(file) {
  if (!file) throw new Error('Nenhum arquivo selecionado.');
  if (file.size === 0) throw new Error('O arquivo está vazio.');
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('Arquivo muito grande. Limite máximo: 5 MB.');
  }
  const type = resolveAttachmentType(file);
  if (!type) {
    throw new Error('Formato não suportado. Envie PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP ou áudio.');
  }
  const url = withMime(await readFileAsDataUrl(file), type);
  return {
    url,
    type,
    name: file.name || 'arquivo',
    size: file.size
  };
}

export const pickSupportedAudioMimeType = () => {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return undefined;
  }
  if (typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  return candidates.find((mime) => window.MediaRecorder.isTypeSupported(mime));
};

export async function audioBlobToAttachment(blob) {
  if (!blob || blob.size === 0) throw new Error('Gravação de áudio vazia.');
  if (blob.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('A gravação excede o limite de 5 MB.');
  }
  const baseType = ((blob.type || 'audio/webm').split(';')[0] || 'audio/webm').toLowerCase();
  const normalizedType = ALLOWED_ATTACHMENT_TYPES.includes(baseType) ? baseType : 'audio/webm';
  const url = withMime(await readFileAsDataUrl(blob), normalizedType);
  const ext = normalizedType.split('/')[1]?.replace('x-', '') || 'webm';
  const name = `audio-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
  return {
    url,
    type: normalizedType,
    name,
    size: blob.size
  };
}
