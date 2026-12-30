import { getApiBaseUrl, getStoredToken } from './apiClient';

export interface ScannedFoodItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_date: string;
  notes?: string;
}

export interface ScanImageResult {
  ok: boolean;
  vision_configured: boolean;
  provider?: string;
  items: ScannedFoodItem[];
  message?: string;
}

export async function scanFoodImage(
  imageUri: string,
  base64Data?: string | null
): Promise<ScanImageResult> {
  const baseUrl = await getApiBaseUrl();
  const token = await getStoredToken();

  const ext = imageUri.split('.').pop()?.toLowerCase() || 'jpg';
  const mime =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    if (base64Data) {
      response = await fetch(`${baseUrl}/api/inventory/scan-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          image_base64: base64Data,
          mime_type: mime,
        }),
      });
    } else {
      const formData = new FormData();
      formData.append('image', {
        uri: imageUri,
        name: `food.${ext}`,
        type: mime,
      } as unknown as Blob);
      delete headers['Content-Type'];
      response = await fetch(`${baseUrl}/api/inventory/scan-image`, {
        method: 'POST',
        headers,
        body: formData,
      });
    }
  } catch (err) {
    throw new Error(
      `Image upload failed (${baseUrl}): ${err instanceof Error ? err.message : 'Network error'}`
    );
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || data.ok === false) {
    throw new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : `Image scan failed (${response.status}).`
    );
  }

  return data as unknown as ScanImageResult;
}
