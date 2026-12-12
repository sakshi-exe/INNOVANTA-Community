import { motion, useScroll, useSpring } from 'framer-motion'

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 160, damping: 28, restDelta: 0.001 })
  return <motion.div className="scroll-progress-bar" style={{ scaleX }} aria-hidden="true" />
}

export function TiltCard({
  children,
  className = '',
  delay = 0,
  interactive = false,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  interactive?: boolean
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16, scale: 0.988 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={
        interactive
          ? { y: -3, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } }
          : undefined
      }
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.5, delay: Math.min(delay, 0.3), ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  )
}
