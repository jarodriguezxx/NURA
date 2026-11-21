export function uploadLimitMB(defaultMB = 10) {
  const configured = Number(import.meta.env?.VITE_UPLOAD_MAX_MB)
  return Number.isInteger(configured) && configured > 0 ? Math.min(defaultMB, configured) : defaultMB
}

export const uploadLimitBytes = (defaultMB = 10) => uploadLimitMB(defaultMB) * 1024 * 1024
