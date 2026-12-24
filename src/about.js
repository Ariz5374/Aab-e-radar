const dialog = document.getElementById('aboutDialog')

document.getElementById('aboutBtn').addEventListener('click', () => dialog.showModal())
document.getElementById('aboutCloseBtn').addEventListener('click', () => dialog.close())

// A click on the dialog element itself means the backdrop was tapped
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close()
})
