import Image from "next/image"
import type { ReactNode } from "react"

type Avatar = { imageUrl: string; name: string; href?: string }

const circle = "h-9 w-9 sm:h-10 sm:w-10 rounded-full border-2 border-white"

export const AvatarCircles = ({ avatars, more, className = "" }: { avatars: Avatar[]; more?: ReactNode; className?: string }) => (
  <div className={`flex -space-x-3 rtl:space-x-reverse ${className}`}>
    {avatars.map((a) => {
      const img = <Image className={`${circle} object-cover shadow-sm`} src={a.imageUrl} width={40} height={40} alt={a.name} title={a.name} unoptimized />
      return a.href ? <a key={a.name} href={a.href}>{img}</a> : <span key={a.name}>{img}</span>
    })}
    {more && <span className={`${circle} flex items-center justify-center bg-ink-900 text-xs font-medium text-white`}>{more}</span>}
  </div>
)
