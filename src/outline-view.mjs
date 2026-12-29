export function drawBranches(
  parent,
  roots,
  { el, change, split, moveBranch, reviewing = false, locked = new Set() },
) {
  let dragged

  function computeIncluded(items) {
    for (const item of items) {
      if (item.children && item.children.length > 0) {
        computeIncluded(item.children)
      }
      if (!item.children?.length) continue
      const lockedIncluded = locked.has(item.key)
      const childrenIncluded =
        item.children?.some((c) => c.included !== false) ?? false
      item.included = lockedIncluded || childrenIncluded
    }
  }

  function updateIndeterminate(items) {
    let checked = 0
    let total = 0
    for (const child of items) {
      if (child.included !== false) checked++
      total++
      if (child.children && child.children.length > 0) {
        const res = updateIndeterminate(child.children)
        checked += res.checked
        total += res.total
      }
    }
    return { checked, total }
  }

  function renderLevel(items, level, branchParent, owner) {
    if (level > 5) return

    items.forEach((item, index) => {
      const branchDiv = el('div', '', branchParent)
      branchDiv.className = 'branch'

      const isLocked = reviewing && locked.has(item.key)

      if (reviewing) {
        const checkbox = el('input', '', branchDiv)
        checkbox.type = 'checkbox'
        checkbox.className = 'branchCheck'
        checkbox.setAttribute(
          'aria-label',
          '구현 선택 ' + (item.statement || ''),
        )
        checkbox.checked = item.included !== false
        checkbox.disabled = isLocked
        if (isLocked) checkbox.checked = true

        const res = updateIndeterminate(item.children || [])
        checkbox.indeterminate = res.checked > 0 && res.checked < res.total

        checkbox.addEventListener('change', () => {
          const setIncluded = (items, value) => {
            for (const child of items) {
              child.included = value
              if (child.children && child.children.length > 0) {
                setIncluded(child.children, value)
              }
            }
          }
          setIncluded(item.children || [], checkbox.checked)
          item.included = checkbox.checked
          computeIncluded(roots)
          change(true)
        })
      }

      if (!reviewing) {
        branchDiv.draggable = true
        branchDiv.ondragstart = (event) => {
          event.stopPropagation()
          dragged = item
          event.dataTransfer.setData('text/plain', '')
          event.dataTransfer.effectAllowed = 'move'
        }
        branchDiv.ondragend = () => {
          dragged = null
        }
        const position = (event) => {
          const box = branchDiv.getBoundingClientRect()
          const y = event.clientY - box.top
          return y < 22 ? 'before' : box.height - y < 22 ? 'after' : 'inside'
        }
        branchDiv.ondragover = (event) => {
          if (!dragged) return
          event.preventDefault()
          event.stopPropagation()
          branchDiv.dataset.drop = position(event)
        }
        branchDiv.ondragleave = (event) => {
          if (!branchDiv.contains(event.relatedTarget))
            delete branchDiv.dataset.drop
        }
        branchDiv.ondrop = (event) => {
          if (!dragged) return
          event.preventDefault()
          event.stopPropagation()
          delete branchDiv.dataset.drop
          if (moveBranch(roots, dragged, item, position(event))) change(true)
          dragged = null
        }
      }

      const labelInput = el('input', '', el('label', '요구사항', branchDiv))
      labelInput.type = 'text'
      labelInput.setAttribute('aria-label', '요구사항')
      labelInput.setAttribute(
        'placeholder',
        '예: 사용자가 로그인할 수 있어야 합니다',
      )
      labelInput.value = item.statement || ''
      labelInput.maxLength = 500
      labelInput.disabled = isLocked
      if (!isLocked) {
        labelInput.addEventListener('input', () => {
          item.statement = labelInput.value
          change()
        })
      }

      const expectedInput = el('input', '', el('label', '완료 조건', branchDiv))
      expectedInput.type = 'text'
      expectedInput.setAttribute('aria-label', '완료 조건')
      expectedInput.setAttribute(
        'placeholder',
        '예: 이메일과 비밀번호 입력 후 대시보드 표시',
      )
      expectedInput.value = item.expected || ''
      expectedInput.maxLength = 500
      expectedInput.disabled = isLocked
      if (!isLocked) {
        expectedInput.addEventListener('input', () => {
          item.expected = expectedInput.value
          change()
        })
      }

      if (!reviewing && !isLocked) {
        for (const [name, label, text, target, position] of [
          ['up', '위로 이동', '↑', items[index - 1], 'before'],
          ['down', '아래로 이동', '↓', items[index + 1], 'after'],
          ['indent', '들여쓰기', '→', items[index - 1], 'inside'],
          ['outdent', '내어쓰기', '←', owner, 'after'],
        ]) {
          const b = el('button', text, branchDiv)
          b.type = 'button'
          b.className = 'move-' + name
          b.title = label
          b.setAttribute('aria-label', label)
          b.disabled = !moveBranch(roots, item, target, position, true)
          b.onclick = () => {
            if (moveBranch(roots, item, target, position)) change(true)
          }
        }
      }

      const actionsContainer = el('div', '', branchDiv)
      actionsContainer.className = 'branchActions'

      if (reviewing) {
        const details = el('details', '', actionsContainer)
        const summary = el('summary', '작업', details)

        if (level < 5) {
          const splitBtn = el('button', 'AI 세분화', details)
          splitBtn.type = 'button'
          splitBtn.disabled = isLocked
          if (!isLocked) {
            splitBtn.addEventListener('click', () => {
              split(item)
            })
          }
        }

        if (level < 5) {
          const addChildBtn = el('button', '하위 추가', details)
          addChildBtn.type = 'button'
          addChildBtn.addEventListener('click', () => {
            item.children = item.children || []
            item.children.push({ statement: '', expected: '', children: [] })
            computeIncluded(roots)
            change(true)
          })
        }

        const deleteBtn = el('button', '삭제', details)
        deleteBtn.type = 'button'
        deleteBtn.disabled = isLocked
        if (!isLocked) {
          deleteBtn.addEventListener('click', () => {
            if (confirm('하위 항목까지 삭제할까요?')) {
              items.splice(index, 1)
              computeIncluded(roots)
              change(true)
            }
          })
        }
      } else if (!isLocked) {
        if (level < 5) {
          const splitBtn = el('button', 'AI 세분화', actionsContainer)
          splitBtn.type = 'button'
          splitBtn.addEventListener('click', () => {
            split(item)
          })
        }

        if (level < 5) {
          const addChildBtn = el('button', '하위 추가', actionsContainer)
          addChildBtn.type = 'button'
          addChildBtn.addEventListener('click', () => {
            item.children = item.children || []
            item.children.push({ statement: '', expected: '', children: [] })
            change(true)
          })
        }

        const deleteBtn = el('button', '삭제', actionsContainer)
        deleteBtn.type = 'button'
        deleteBtn.addEventListener('click', () => {
          if (confirm('하위 항목까지 삭제할까요?')) {
            items.splice(index, 1)
            change(true)
          }
        })
      }

      if (item.children && item.children.length > 0) {
        const childrenDiv = el('div', '', branchDiv)
        childrenDiv.className = 'branchChildren'
        renderLevel(item.children, level + 1, childrenDiv, item)
      }
    })
  }

  computeIncluded(roots)
  renderLevel(roots, 1, parent)
}

// Use object identity so unsaved siblings with no keys can be moved safely.
export function moveBranch(roots, node, target, position, preview = false) {
  function locate(list, wanted, depth = 1) {
    for (const item of list) {
      if (item === wanted) return { list, depth }
      const found = locate(item.children || [], wanted, depth + 1)
      if (found) return found
    }
  }
  const height = (item) => 1 + Math.max(0, ...(item.children || []).map(height))
  if (
    !node ||
    !target ||
    node === target ||
    !['before', 'after', 'inside'].includes(position)
  )
    return false
  const from = locate(roots, node),
    to = locate(roots, target)
  if (!from || !to || locate(node.children || [], target)) return false
  if (to.depth + height(node) - (position === 'inside' ? 0 : 1) > 5)
    return false
  if (preview) return true
  from.list.splice(from.list.indexOf(node), 1)
  if (position === 'inside') (target.children ??= []).push(node)
  else
    to.list.splice(
      to.list.indexOf(target) + Number(position === 'after'),
      0,
      node,
    )
  return true
}
