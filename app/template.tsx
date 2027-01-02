/** Re-mounts on each page change, so every page fades in. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out">{children}</div>
}
