function DocViewer({ url, name, emptyText = 'Nenhum documento selecionado. Envie um arquivo pelo Extrator.' }) {
  const ext = name ? name.split('.').pop().toLowerCase() : ''

  let content
  if (!url) {
    content = <p>{emptyText}</p>
  } else if (ext === 'pdf') {
    content = <iframe className="docviewer__frame" src={url} title={name} />
  } else if (['png', 'jpg', 'jpeg'].includes(ext)) {
    content = <img className="docviewer__image" src={url} alt={name} />
  } else {
    content = <p>Pré-visualização indisponível para planilhas ({name}).</p>
  }

  return <div className="docviewer">{content}</div>
}

export default DocViewer