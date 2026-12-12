import { QRCodeSVG } from 'qrcode.react'

interface QrCodeSvgProps {
  value: string
  size?: number
}

export function QrCodeSvg({ value, size = 128 }: QrCodeSvgProps) {
  return (
    <QRCodeSVG
      value={value}
      size={size}
      level="H"
      marginSize={2}
      bgColor="#ffffff"
      fgColor="#161518"
      title={"INNOVANTA ticket " + value}
      role="img"
      aria-label={"Scannable QR code for ticket " + value}
    />
  )
}
