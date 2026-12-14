const ALLOWED_IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/gif']

export function validateImageFile(file, maxRawMB = 10) {
  if (!file) throw new Error('No file selected')
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Only WebP, JPEG, PNG, or GIF images are allowed')
  }
  if (file.size > maxRawMB * 1024 * 1024) {
    throw new Error(`Image must be ${maxRawMB} MB or smaller`)
  }
}

export function validateCompressedSize(blob, maxMB) {
  if (blob.size > maxMB * 1024 * 1024) {
    throw new Error(`Compressed image exceeds ${maxMB} MB limit`)
  }
}

export function extractStoragePath(url, bucket) {
  if (!url) return null
  const marker = `/object/public/${bucket}/`
  const idx = url.indexOf(marker)
  return idx !== -1 ? url.slice(idx + marker.length) : null
}
