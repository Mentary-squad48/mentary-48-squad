import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Menu, X, FileText, ClipboardList, BookOpen, BarChart3, LogOut } from 'lucide-react'
import { supabase } from "../services/supabase";

export default function Sidebar() {
  const [isOpen, setIsOpen] = useState(true)
  const navigate = useNavigate()

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <>
      {/* O slot reserva o espaço na tela (no celular ele vai sumir via CSS) */}
      <div className={`sidebar-slot ${!isOpen ? 'sidebar-slot--closed' : ''}`}></div>

      {/* O menu em si */}
      <aside className={`sidebar ${!isOpen ? 'sidebar--closed' : ''}`}>
        <button onClick={() => setIsOpen(false)} className="sidebar__close-btn" aria-label="Fechar menu">
          <X size={24} />
        </button>

        <div className="sidebar__logo">
          <span style={{ fontSize: '32px', fontWeight: 'bold' }}>M</span>
        </div>
        <h2 className="sidebar__school">Mentary</h2>

        <nav className="sidebar__nav">
          <NavLink to="/extrator" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <FileText />
            <span className="sidebar__label">Extrator</span>
          </NavLink>
          <NavLink to="/banco" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <BookOpen />
            <span className="sidebar__label">Banco de Questões</span>
          </NavLink>
          <NavLink to="/revisar-depois" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <ClipboardList />
            <span className="sidebar__label">Revisar Depois</span>
          </NavLink>
          <NavLink to="/inteligencia" className={({ isActive }) => `sidebar__link ${isActive ? 'active' : ''}`}>
            <BarChart3 />
            <span className="sidebar__label">Inteligência Avaliativa</span>
          </NavLink>
        </nav>

        <div className="sidebar__footer">
          <button className="sidebar__link" onClick={handleLogout}>
            <LogOut />
            <span className="sidebar__label">Sair</span>
          </button>
        </div>
      </aside>

      {/* Botão hambúrguer que aparece quando o menu está fechado */}
      {!isOpen && (
        <button onClick={() => setIsOpen(true)} className="sidebar__open-btn" aria-label="Abrir menu">
          <Menu size={28} />
        </button>
      )}
    </>
  )
}