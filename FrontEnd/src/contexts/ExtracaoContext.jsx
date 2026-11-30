import { createContext, useContext, useState } from 'react'

// Conjunto em revisão: compartilhado entre Revisão e Resumo.
// origem: 'extracao' | 'banco' | 'fila'. returnTo: para onde voltar ao terminar.
const ExtracaoContext = createContext(null)

export function ExtracaoProvider({ children }) {
  const [questions, setQuestions] = useState([])
  const [file, setFile] = useState(null) // { url, name } do documento original, se ainda estiver disponível
  const [documentId, setDocumentId] = useState(null)
  const [origem, setOrigem] = useState(null)
  const [returnTo, setReturnTo] = useState(null)

  function load(doc, fileInfo = null, from = 'extracao', back = null) {
    setQuestions(doc.questoes)
    setDocumentId(doc.id)
    setFile(fileInfo)
    setOrigem(from)
    setReturnTo(back)
  }

  function reset() {
    setQuestions([])
    setFile(null)
    setDocumentId(null)
    setOrigem(null)
    setReturnTo(null)
  }

  return (
    <ExtracaoContext.Provider value={{ questions, setQuestions, file, documentId, origem, returnTo, load, reset }}>
      {children}
    </ExtracaoContext.Provider>
  )
}

export const useExtracao = () => useContext(ExtracaoContext)