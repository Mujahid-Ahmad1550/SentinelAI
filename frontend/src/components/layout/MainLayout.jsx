import { Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { useApp } from '../../context/AppContext'

export default function MainLayout() {
  const { mobileNav, setMobileNav } = useApp()
  const loc = useLocation()
  return (
    <div className="min-h-full">
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[270px] z-40"><Sidebar /></aside>
      <AnimatePresence>
        {mobileNav && (
          <>
            <motion.div className="fixed inset-0 bg-navy/60 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)} />
            <motion.aside className="fixed inset-y-0 left-0 w-[280px] z-50 lg:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'tween', duration: 0.2 }}>
              <Sidebar showClose onNavigate={() => setMobileNav(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="lg:ml-[270px] min-w-0">
        <Topbar />
        <main className="px-4 sm:px-6 pb-10 pt-5 xl:pt-5 max-w-[1500px]">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}
