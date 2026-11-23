const bubbles = [
  'left-[-140px] top-[6%] h-[460px] w-[460px] bubble-a',
  'right-[-120px] top-[38%] h-[520px] w-[520px] bubble-b',
  'right-[100px] top-[-30%] h-[520px] w-[520px] bubble-c',
  'left-[22%] bottom-[-180px] h-[480px] w-[480px] bubble-d',
]

export default function FloatingBubbles({ className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${className}`}>
      {bubbles.map((classes) => (
        <span
          key={classes}
          className={'absolute rounded-full bg-[#C2A3D1] ' + classes}
        />
      ))}
    </div>
  )
}