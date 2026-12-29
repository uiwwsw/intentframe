export function drawBranches(parent, items, { el, change, split }) {
  function renderLevel(items, level, branchParent) {
    if (level > 5) return

    items.forEach((item, index) => {
      const branchDiv = el('div', '', branchParent)
      branchDiv.className = 'branch'

      const labelInput = el('input', '', el('label', '요구사항', branchDiv))
      labelInput.type = 'text'
      labelInput.setAttribute('aria-label', '요구사항')
      labelInput.setAttribute(
        'placeholder',
        '예: 사용자가 로그인할 수 있어야 합니다',
      )
      labelInput.value = item.statement || ''
      labelInput.maxLength = 500
      labelInput.addEventListener('input', () => {
        item.statement = labelInput.value
        change()
      })

      const expectedInput = el('input', '', el('label', '완료 조건', branchDiv))
      expectedInput.type = 'text'
      expectedInput.setAttribute('aria-label', '완료 조건')
      expectedInput.setAttribute(
        'placeholder',
        '예: 이메일과 비밀번호 입력 후 대시보드 표시',
      )
      expectedInput.value = item.expected || ''
      expectedInput.maxLength = 500
      expectedInput.addEventListener('input', () => {
        item.expected = expectedInput.value
        change()
      })

      if (level < 5) {
        const splitBtn = el('button', 'AI 세분화', branchDiv)
        splitBtn.type = 'button'
        splitBtn.addEventListener('click', () => {
          split(item)
        })
      }

      if (level < 5) {
        const addChildBtn = el('button', '하위 추가', branchDiv)
        addChildBtn.type = 'button'
        addChildBtn.addEventListener('click', () => {
          item.children = item.children || []
          item.children.push({ statement: '', expected: '', children: [] })
          change(true)
        })
      }

      const deleteBtn = el('button', '삭제', branchDiv)
      deleteBtn.type = 'button'
      deleteBtn.addEventListener('click', () => {
        if (confirm('하위 항목까지 삭제할까요?')) {
          items.splice(index, 1)
          change(true)
        }
      })

      if (item.children && item.children.length > 0) {
        const childrenDiv = el('div', '', branchDiv)
        childrenDiv.className = 'branchChildren'
        renderLevel(item.children, level + 1, childrenDiv)
      }
    })
  }

  renderLevel(items, 1, parent)
}
