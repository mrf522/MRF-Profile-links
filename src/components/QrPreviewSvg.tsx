import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrPreviewImageProps {
  url: string;
  foregroundHex: string;
  backgroundHex: string;
  errorCorrection: 'L' | 'M' | 'Q' | 'H';
  title: string;
  size?: number;
}

export function QrPreviewImage({
  url,
  foregroundHex,
  backgroundHex,
  errorCorrection,
  title,
  size = 128,
}: QrPreviewImageProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      errorCorrectionLevel: errorCorrection,
      margin: 2,
      width: size * 2,
      color: {
        dark: foregroundHex,
        light: backgroundHex,
      },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [url, foregroundHex, backgroundHex, errorCorrection, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="bg-slate-100 border border-slate-200 rounded flex items-center justify-center text-[11px] text-slate-400"
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${title}`}
      width={size}
      height={size}
      className="border border-slate-200 rounded bg-white shrink-0"
    />
  );
}
