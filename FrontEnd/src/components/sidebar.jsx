import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { ClipboardCheck, Clock, FileText, Library, LogOut, User } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

const MOBILE_QUERY = '(max-width: 900px)'

function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY)
    const onChange = (e) => setMobile(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return mobile
}

const linkClass = ({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`

// compact: Revisão/Resumo e telas pequenas mostram só os ícones; a barra abre sozinha ao passar
// o mouse (ou ao focar/tocar) e fecha ao sair, sem precisar de botão.
function Sidebar({ compact = false }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const mobile = useIsMobile()
  const rail = compact || mobile

  async function sair() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className={`sidebar-slot ${rail ? 'sidebar-slot--rail' : ''}`}>
      <aside className="sidebar" aria-label="Menu principal">
        <div className="sidebar__logo">
          <User size={64} strokeWidth={1.5} />
        </div>
        <h2 className="sidebar__school">Escola municipal de Santana</h2>

        <nav className="sidebar__nav">
          <NavLink to="/banco" className={linkClass} title="Banco de questões">
            <Library size={22} />
            <span className="sidebar__label">Banco de questões</span>
          </NavLink>

          <NavLink to="/extrator" className={linkClass} title="Extrator de questões">
            <FileText size={22} />
            <span className="sidebar__label">Extrator de questões</span>
          </NavLink>

          <NavLink to="/revisar-depois" className={linkClass} title="Revisar depois">
            <Clock size={22} />
            <span className="sidebar__label">Revisar depois</span>
          </NavLink>

        </nav>

        <div className="sidebar__footer">
          <button className="sidebar__link" onClick={sair} title="Sair">
            <LogOut size={22} />
            <span className="sidebar__label">Sair</span>
          </button>
        </div>
      </aside>
    </div>
  )
}

export default Sidebar