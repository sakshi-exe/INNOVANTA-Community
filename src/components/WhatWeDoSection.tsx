import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import './WhatWeDoSection.css'

interface WhatWeDoItem {
  number: string
  title: string
  description: string
}

const WHAT_WE_DO_ITEMS: WhatWeDoItem[] = [
  {
    number: '01',
    title: 'Build projects',
    description:
      'Ship real products, not prototypes. Collaborate in cross-functional teams to design, engineer, and launch software and hardware builds.',
  },
  {
    number: '02',
    title: 'Conduct research',
    description:
      'Explore emerging technologies, publish technical findings, and turn open-ended curiosity into structured experimentation.',
  },
  {
    number: '03',
    title: 'Host events',
    description:
      'Organize workshops, hackathons, demo days, and founder talks that bring builders and thinkers together in person.',
  },
  {
    number: '04',
    title: 'Develop communities',
    description:
      'Grow specialized student circles across AI, design, engineering, and entrepreneurship where members learn by doing.',
  },
  {
    number: '05',
    title: 'Connect innovators',
    description:
      'Bridge ambitious students with mentors, researchers, and fellow creators across campuses and disciplines.',
  },
  {
    number: '06',
    title: 'Create opportunities',
    description:
      'Open doors to real-world internships, startup collaborations, showcase stages, and leadership roles.',
  },
]

export function WhatWeDoSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  const toggleItem = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index))
  }

  return (
    <section className="section what-we-do" aria-labelledby="what-we-do-heading">
      <motion.div
        className="what-we-do__intro"
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="what-we-do__eyebrow">What we do</span>
        <h2 id="what-we-do-heading" className="what-we-do__title">
          From curiosity to
          <br />
          creation
        </h2>
        <p className="what-we-do__desc">
          Innovanta is a student community for building projects, exploring research, and creating opportunities.
        </p>
      </motion.div>

      <div className="what-we-do__accordion">
        {WHAT_WE_DO_ITEMS.map((item, index) => {
          const isOpen = openIndex === index
          const triggerId = `what-we-do-trigger-${item.number}`
          const panelId = `what-we-do-panel-${item.number}`

          return (
            <div
              key={item.number}
              className={`what-we-do__item${isOpen ? ' is-open' : ''}`}
            >
              <button
                id={triggerId}
                type="button"
                className="what-we-do__trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(index)}
              >
                <span className="what-we-do__num">{item.number}</span>
                <span className="what-we-do__item-title">{item.title}</span>
                <span className="what-we-do__icon" aria-hidden="true">
                  <Plus size={18} strokeWidth={1.5} />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className="what-we-do__panel"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <p className="what-we-do__item-desc">{item.description}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </section>
  )
}
