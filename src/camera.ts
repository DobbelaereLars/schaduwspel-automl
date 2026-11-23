export class CameraError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'CameraError';
  }
}

function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Je gaf geen toestemming voor de camera. Sta de camera toe in de instellingen van je browser en probeer opnieuw.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Er is geen camera gevonden op dit toestel.';
    case 'NotReadableError':
      return 'De camera is in gebruik door een andere app. Sluit die app en probeer opnieuw.';
    default:
      return 'De camera starten lukte niet.';
  }
}

/**
 * Start de achtercamera (die richt je op de muur) en toont ze in het video-element.
 * Het beeld blijft in de browser: er wordt niets opgenomen of verstuurd.
 */
export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CameraError('De camera werkt enkel via HTTPS (of op localhost).');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('Deze browser ondersteunt geen camera.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 640 },
        height: { ideal: 640 },
      },
    });
  } catch (error) {
    throw new CameraError(explain(error), { cause: error });
  }

  // iOS Safari speelt enkel inline af als de video gedempt is en playsinline heeft.
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch (error) {
    stopCamera(stream);
    throw new CameraError('Het camerabeeld kon niet afgespeeld worden.', { cause: error });
  }
  return stream;
}

export function stopCamera(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((track) => track.stop());
}
