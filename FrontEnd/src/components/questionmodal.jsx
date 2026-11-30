import { useEffect, useRef } from 'react'
import { Check, X } from 'lucide-react'
import { formatLabel } from '../services/documents'
import './questionmodal.css'

const LETTERS = ['A', 'B', 'C', 'D', 'E']

// Janela com a questão completa (somente leitura): enunciado, alternativas, gabarito e detalhes.
export default function QuestionModal({ question: q, onClose }) {
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current()
    const previous = document.body.style.overflow
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden' // trava a rolagem da página por trás
    closeRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [])

  const details = [
    ['Disciplina', formatLabel(q.disciplina)],
    ['Ano escolar', formatLabel(q.ano)],
    ['Dificuldade', formatLabel(q.dificuldade)],
    ['Habilidade BNCC', q.bncc],
    ['Descritor SAEB', q.saeb],
    ['Página', q.paginas.length ? q.paginas.join(', ') : ''],
  ].filter(([, value]) => value)

  return (
    <div className="qmodal__overlay" onClick={onClose}>
      <div className="qmodal" role="dialog" aria-modal="true" aria-label="Questão" onClick={(e) => e.stopPropagation()}>
        <header className="qmodal__header">
          <div>
            <h2>Questão</h2>
            {(q.prova || q.documentoNome) && <p>{q.prova || q.documentoNome}</p>}
          </div>
          <button ref={closeRef} className="qmodal__close" onClick={onClose} aria-label="Fechar">
            <X size={22} />
          </button>
        </header>

        <div className="qmodal__body">
          {q.apoio && (
            <section>
              <h3>Texto de apoio</h3>
              <p className="qmodal__text">{q.apoio}</p>
            </section>
          )}

          <section>
            <h3>Enunciado</h3>
            <p className="qmodal__text">{q.enunciado}</p>
          </section>

          <section>
            <h3>Alternativas</h3>
            <ol className="qmodal__alts">
              {q.alternativas.map((alt, i) => (
                <li key={i} className={i === q.gabarito ? 'is-correct' : ''}>
                  <span className="qmodal__letter">{LETTERS[i]}</span>
                  <span className="qmodal__alt">{alt}</span>
                  {i === q.gabarito && <span className="qmodal__badge"><Check size={14} /> Resposta correta</span>}
                </li>
              ))}
            </ol>
          </section>

          {q.explicacao && (
            <section>
              <h3>Explicação</h3>
              <p className="qmodal__text qmodal__text--soft">{q.explicacao}</p>
            </section>
          )}

          {details.length > 0 && (
            <section>
              <h3>Detalhes</h3>
              <dl className="qmodal__details">
                {details.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}