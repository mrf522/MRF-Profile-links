import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  const prefersReducedMotion = useReducedMotion();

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
        className="bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-center text-[11px] text-slate-400 animate-pulse shrink-0"
      >
        QR
      </div>
    );
  }

  return (
    <motion.div
      style={{ width: size, height: size }}
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.92, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.035 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="mrf-qr-plate group relative rounded-lg overflow-hidden border border-[#DFDCD2] bg-white shrink-0 shadow-[0_2px_10px_rgba(11,18,33,0.06)] hover:shadow-[0_14px_28px_rgba(11,18,33,0.16)] hover:border-[#D9AE57]/75 transition-[box-shadow,border-color] duration-300"
    >
      <img
        src={dataUrl}
        alt={`QR code for ${title}`}
        width={size}
        height={size}
        className="w-full h-full object-contain block transition-transform duration-300 ease-out group-hover:scale-[1.02]"
      />
      {!prefersReducedMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-[160%] transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/40 to-transparent -skew-x-12"
        />
      )}
    </motion.div>
  );
}
