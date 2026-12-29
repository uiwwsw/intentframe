export function mountSkills({ $, api, render, task }) {
  let editingSkill = null
  let currentData = null
  let currentNode = null

  function skillPanel() {
    return $('skillPanel')
  }

  function showPanel(data, n) {
    const panel = skillPanel()
    if (!n.qa) {
      panel.hidden = true
      return
    }
    panel.hidden = false
    if (currentNode?.id !== n.id) editingSkill = null
    currentData = data
    currentNode = n
    draw()
  }

  function draw() {
    const panel = skillPanel()
    const { skills } = currentData
    const { decisions } = currentNode
    const n = currentNode
    const items = n.verification.items || []

    panel.replaceChildren()

    const summary = document.createElement('summary')
    summary.textContent = '구현 규칙'
    panel.append(summary)

    if (!skills.length) {
      const empty = document.createElement('p')
      empty.textContent =
        '승인된 구현 규칙이 없습니다. 아래에서 새 규칙을 추가하세요.'
      panel.append(empty)
    } else {
      const list = document.createElement('ul')
      list.style.margin = '8px 0'
      list.style.paddingLeft = '20px'
      for (const skill of skills) {
        if (skill.disabled) {
          const note = document.createElement('li')
          note.textContent = skill.id + ' v' + skill.version + ' · 비활성'
          list.append(note)
          continue
        }
        const li = document.createElement('li')
        li.style.margin = '6px 0'
        const badge = document.createElement('span')
        badge.style.display = 'inline-block'
        badge.style.padding = '2px 6px'
        badge.style.borderRadius = '4px'
        badge.style.fontSize = '11px'
        badge.style.marginRight = '8px'
        badge.style.background = skill.critical ? '#fee2e2' : '#dbeafe'
        badge.style.color = skill.critical ? '#991b1b' : '#1e40af'
        badge.textContent = skill.critical ? '필수' : '권장'
        li.append(badge)
        const name = document.createElement('strong')
        name.textContent =
          ' ' + skill.id + ' (v' + skill.version + ') · ' + skill.purpose
        li.append(name)
        if (skill.match) {
          const match = document.createElement('small')
          match.style.marginLeft = '8px'
          match.style.color = '#666'
          match.textContent =
            ' · 적용: ' +
            (skill.scope === 'explicit'
              ? 'ID ' + skill.match
              : skill.scope === 'project'
                ? '전체'
                : '키워드 ' + skill.match)
          li.append(match)
        }
        const edit = document.createElement('button')
        edit.textContent = '개정'
        edit.onclick = () => {
          editingSkill = { data: skill, isNew: false }
          draw()
        }
        li.append(edit)
        list.append(li)
      }
      panel.append(list)
    }

    for (const d of decisions || []) {
      const entry = document.createElement('details')
      const label = document.createElement('summary')
      label.textContent =
        d.skillId +
        ' v' +
        d.skillVersion +
        ' · ' +
        d.requirementId +
        ' · ' +
        d.outcome
      entry.append(label)
      const text = document.createElement('p')
      text.textContent = [
        d.decision,
        d.rationale,
        d.reason,
        d.changedFiles.join(', '),
        d.evidenceIds.join(', '),
      ]
        .filter(Boolean)
        .join(' · ')
      entry.append(text)
      const failures = decisions.filter(
        (other) =>
          other.skillId === d.skillId &&
          other.skillVersion === d.skillVersion &&
          other.outcome === 'fail',
      )
      if (failures.length >= 2 && failures[0] === d) {
        const suggestion = document.createElement('p')
        suggestion.textContent =
          '같은 버전에서 ' +
          failures.length +
          '회 실패했습니다. 위 근거를 확인하고 실패한 조건을 재현하는 검사를 개정안에 추가하세요.'
        entry.append(suggestion)
      }
      panel.append(entry)
    }

    const formSection = document.createElement('section')
    formSection.style.marginTop = '16px'
    formSection.style.paddingTop = '12px'
    formSection.style.borderTop = '1px solid #e5e7eb'

    const formTitle = document.createElement('h3')
    formTitle.style.margin = '0 0 12px'
    formTitle.style.fontSize = '14px'
    formTitle.textContent = editingSkill
      ? editingSkill.isNew
        ? '새 구현 규칙 추가'
        : '규칙 편집 · ' + editingSkill.data.id
      : '새 규칙 만들기'
    formSection.append(formTitle)

    if (!editingSkill) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = '＋ 새 구현 규칙 추가'
      btn.style.padding = '8px 12px'
      btn.style.background = '#3b82f6'
      btn.style.color = '#fff'
      btn.style.border = 'none'
      btn.style.borderRadius = '6px'
      btn.style.cursor = 'pointer'
      const source = document.createElement('select')
      source.setAttribute('aria-label', '규칙 초안의 기준')
      source.add(new Option('빈 규칙에서 시작', ''))
      for (const i of items.filter(
        (i) => !i.skill && !['delivery', 'policy'].includes(i.origin),
      ))
        source.add(new Option(i.text, i.id))
      btn.onclick = () => {
        const item = items.find((i) => i.id === source.value)
        const data = defaultSkill()
        if (item)
          Object.assign(data, {
            match: item.id,
            purpose: item.text.slice(0, 240),
            source: n.id + ' · ' + item.id,
            instructions: (item.expected || item.text).slice(0, 1000),
            rules: [
              {
                kind: 'manual',
                title: (item.expected || item.text).slice(0, 200),
              },
            ],
          })
        editingSkill = { isNew: true, data }
        draw()
      }
      formSection.append(source, btn)
    } else {
      const form = buildForm(editingSkill.data, editingSkill.isNew)
      formSection.append(form)
    }

    panel.append(formSection)
  }

  function defaultSkill() {
    return {
      id: '',
      purpose: '',
      source: '',
      instructions: '',
      scope: 'explicit',
      match: '',
      framework: '*',
      critical: false,
      rules: [{ kind: 'manual', title: '직접 확인할 내용' }],
    }
  }

  function buildForm(skill, isNew) {
    const form = document.createElement('form')
    form.style.display = 'grid'
    form.style.gap = '10px'
    form.style.maxWidth = '520px'

    const fields = [
      {
        key: 'id',
        label: 'ID *',
        type: 'text',
        required: true,
        placeholder: '소문자 시작, 영문/숫자/하이픈 (예: checkout-flow)',
        pattern: '^[a-z][a-z0-9-]{0,47}$',
        help: '소문자로 시작하는 영문, 숫자, 하이픈만 가능',
      },
      {
        key: 'purpose',
        label: '목적 *',
        type: 'text',
        required: true,
        placeholder: '이 규칙이 해결하려는 문제 한 줄',
      },
      {
        key: 'source',
        label: '출처 *',
        type: 'text',
        required: true,
        placeholder: '문서/이슈/회의 등 출처',
      },
      {
        key: 'instructions',
        label: '실행 지침 *',
        type: 'text',
        required: true,
        placeholder:
          'AI가 따를 한 줄 지침 (예: 장바구니 단계에서 수량 변경 시 합계 즉시 갱신)',
      },
      {
        key: 'scope',
        label: '적용 범위 *',
        type: 'select',
        required: true,
        options: [
          { value: 'explicit', label: 'explicit — 지정한 요구사항 ID만' },
          { value: 'project', label: 'project — 전체 페이지' },
          { value: 'recommend', label: 'recommend — 키워드 포함 시' },
        ],
      },
      {
        key: 'match',
        label: '매칭 값',
        type: 'text',
        placeholder:
          'scope=explicit: 요구사항 ID / scope=recommend: 키워드 / project: 빈 값',
      },
      {
        key: 'framework',
        label: '프레임워크 *',
        type: 'select',
        required: true,
        options: [
          { value: '*', label: '* — 전체' },
          { value: 'vanilla', label: 'vanilla' },
          { value: 'react', label: 'react' },
          { value: 'next', label: 'next' },
          { value: 'custom', label: 'custom' },
        ],
      },
      {
        key: 'critical',
        label: '필수 규칙',
        type: 'checkbox',
        help: '체크 시 검증에서 필수로 적용',
      },
    ]

    for (const field of fields) {
      const wrapper = document.createElement('div')
      wrapper.style.display = 'flex'
      wrapper.style.flexDirection = 'column'
      wrapper.style.gap = '4px'

      const label = document.createElement('label')
      label.textContent = field.label
      label.style.fontSize = '13px'
      label.style.fontWeight = '500'
      wrapper.append(label)

      let input
      if (field.type === 'select') {
        input = document.createElement('select')
        input.id = 'skill-' + field.key
        for (const opt of field.options) {
          const option = document.createElement('option')
          option.value = opt.value
          option.textContent = opt.label
          input.append(option)
        }
      } else if (field.type === 'checkbox') {
        input = document.createElement('input')
        input.type = 'checkbox'
        input.id = 'skill-' + field.key
        wrapper.style.flexDirection = 'row'
        wrapper.style.alignItems = 'center'
        wrapper.style.gap = '8px'
        wrapper.insertBefore(input, label)
      } else {
        input = document.createElement('input')
        input.type = field.type || 'text'
        input.id = 'skill-' + field.key
        if (field.required) input.required = true
        if (field.placeholder) input.placeholder = field.placeholder
        if (field.pattern) input.pattern = field.pattern
      }
      label.htmlFor = input.id
      if (field.type === 'checkbox') input.checked = !!skill[field.key]
      else input.value = skill[field.key] ?? ''
      if (field.key === 'id' && !isNew) input.readOnly = true
      input.style.padding = '8px 10px'
      input.style.border = '1px solid #d1d5db'
      input.style.borderRadius = '6px'
      input.style.fontSize = '13px'
      wrapper.append(input)

      if (field.help) {
        const help = document.createElement('small')
        help.style.color = '#6b7280'
        help.textContent = field.help
        wrapper.append(help)
      }

      form.append(wrapper)
    }

    const rulesLabel = document.createElement('label')
    rulesLabel.htmlFor = 'skill-rules'
    rulesLabel.textContent = '검사 규칙 * (JSON 배열, 최대 12개)'
    rulesLabel.style.fontSize = '13px'
    rulesLabel.style.fontWeight = '500'
    form.append(rulesLabel)

    const rulesTextarea = document.createElement('textarea')
    rulesTextarea.id = 'skill-rules'
    rulesTextarea.style.width = '100%'
    rulesTextarea.style.minHeight = '180px'
    rulesTextarea.style.padding = '10px'
    rulesTextarea.style.border = '1px solid #d1d5db'
    rulesTextarea.style.borderRadius = '6px'
    rulesTextarea.style.fontFamily = 'monospace'
    rulesTextarea.style.fontSize = '12px'
    rulesTextarea.style.lineHeight = '1.5'
    rulesTextarea.style.boxSizing = 'border-box'
    rulesTextarea.value = JSON.stringify(skill.rules, null, 2)
    form.append(rulesTextarea)

    const examples = document.createElement('details')
    examples.style.marginTop = '6px'
    const examplesSummary = document.createElement('summary')
    examplesSummary.style.cursor = 'pointer'
    examplesSummary.style.fontSize = '12px'
    examplesSummary.style.color = '#6b7280'
    examplesSummary.textContent = '규칙 종류별 예시 보기'
    examples.append(examplesSummary)

    const examplesContent = document.createElement('div')
    examplesContent.style.marginTop = '8px'
    examplesContent.style.fontSize = '12px'
    examplesContent.style.lineHeight = '1.7'
    examplesContent.innerHTML = `
      <strong>manual</strong> (직접 확인): <code>{"kind":"manual","title":"결제 완료 화면 표시"}</code><br>
      <strong>browser</strong> (브라우저 단계): <code>{"kind":"browser","title":"주문","steps":[["show","주문"],["click","결제하기"],["wait","완료"]]}</code><br>
      지원 단계: show/click/type/wait/assert/navigate/select/scroll/hover/drag/press<br>
      <strong>contains</strong> (필수 문자열): <code>{"kind":"contains","title":"주문 번호 표시","value":"주문번호"}</code><br>
      <strong>forbid</strong> (금지 문자열): <code>{"kind":"forbid","title":"에러 노출 금지","value":"Error"}</code><br>
      <strong>files</strong> (파일 범위): <code>{"kind":"files","title":"결제 모듈만 변경","value":"src/payment/"}</code>
    `
    examples.append(examplesContent)
    form.append(examples)

    const actions = document.createElement('div')
    actions.style.display = 'flex'
    actions.style.gap = '8px'
    actions.style.marginTop = '8px'

    const saveBtn = document.createElement('button')
    saveBtn.type = 'button'
    saveBtn.textContent = isNew ? '추가 승인 요청' : '변경 승인 요청'
    saveBtn.className = 'primary'
    saveBtn.style.padding = '10px 16px'
    saveBtn.style.background = '#16a34a'
    saveBtn.style.color = '#fff'
    saveBtn.style.border = 'none'
    saveBtn.style.borderRadius = '6px'
    saveBtn.style.cursor = 'pointer'
    saveBtn.style.fontWeight = '500'
    saveBtn.onclick = () => handleSubmit(skill, isNew)
    actions.append(saveBtn)

    const cancelBtn = document.createElement('button')
    cancelBtn.type = 'button'
    cancelBtn.textContent = '취소'
    cancelBtn.style.padding = '10px 16px'
    cancelBtn.style.background = '#fff'
    cancelBtn.style.color = '#374151'
    cancelBtn.style.border = '1px solid #d1d5db'
    cancelBtn.style.borderRadius = '6px'
    cancelBtn.style.cursor = 'pointer'
    cancelBtn.onclick = () => {
      editingSkill = null
      draw()
    }
    actions.append(cancelBtn)

    if (!isNew) {
      const disableBtn = document.createElement('button')
      disableBtn.type = 'button'
      disableBtn.textContent = '비활성화'
      disableBtn.style.padding = '10px 16px'
      disableBtn.style.background = '#fff'
      disableBtn.style.color = '#dc2626'
      disableBtn.style.border = '1px solid #fca5a5'
      disableBtn.style.borderRadius = '6px'
      disableBtn.style.cursor = 'pointer'
      disableBtn.onclick = () => handleDisable(skill)
      actions.append(disableBtn)
    }

    form.append(actions)
    return form
  }

  function handleSubmit(currentSkill, isNew) {
    const id = $('skill-id').value.trim()
    const purpose = $('skill-purpose').value.trim()
    const source = $('skill-source').value.trim()
    const instructions = $('skill-instructions').value.trim()
    const scope = $('skill-scope').value
    const match = $('skill-match').value.trim()
    const framework = $('skill-framework').value
    const critical = $('skill-critical').checked
    let rules

    try {
      rules = JSON.parse($('skill-rules').value)
    } catch (e) {
      alert('rules JSON 형식이 올바르지 않습니다: ' + e.message)
      return
    }

    if (!id || !/^[a-z][a-z0-9-]{0,47}$/.test(id)) {
      alert(
        'ID는 소문자로 시작하는 영문, 숫자, 하이픈만 사용하세요 (최대 48자)',
      )
      return
    }
    if (!purpose) return alert('목적을 입력하세요.')
    if (!source) return alert('출처를 입력하세요.')
    if (!instructions) return alert('실행 지침을 입력하세요.')
    if (!Array.isArray(rules) || rules.length === 0 || rules.length > 12) {
      return alert('rules는 1~12개 항목의 배열이어야 합니다.')
    }

    for (const rule of rules) {
      if (
        !rule.kind ||
        !['manual', 'browser', 'contains', 'forbid', 'files'].includes(
          rule.kind,
        )
      ) {
        return alert('알 수 없는 규칙 종류: ' + rule.kind)
      }
      if (
        !rule.title ||
        typeof rule.title !== 'string' ||
        rule.title.length > 240
      ) {
        return alert('각 규칙에 title(1~240자)을 지정하세요.')
      }
      if (rule.kind === 'browser') {
        if (!Array.isArray(rule.steps) || !rule.steps.length) {
          return alert('browser 규칙은 steps 배열이 필요합니다.')
        }
        for (const step of rule.steps) {
          if (
            !Array.isArray(step) ||
            step.length < 2 ||
            ![
              'show',
              'click',
              'type',
              'wait',
              'assert',
              'navigate',
              'select',
              'scroll',
              'hover',
              'drag',
              'press',
            ].includes(step[0])
          ) {
            return alert(
              'browser step 형식: ["동작", "값"] — 지원: show/click/type/wait/assert/navigate/select/scroll/hover/drag/press',
            )
          }
        }
      } else if (rule.kind !== 'manual') {
        if (
          !rule.value ||
          typeof rule.value !== 'string' ||
          rule.value.length > 240
        ) {
          return alert(rule.kind + ' 규칙은 value(1~240자)가 필요합니다.')
        }
        if (
          rule.kind === 'files' &&
          (!/^[\p{L}\p{N}_.\/-]+$/u.test(rule.value) ||
            rule.value.startsWith('/') ||
            rule.value.includes('..'))
        ) {
          return alert('files value는 프로젝트 상대 경로여야 합니다.')
        }
      }
    }

    const titles = rules.map((r) => r.title)
    if (new Set(titles).size !== titles.length) {
      return alert('규칙 title이 중복됩니다.')
    }

    const skillData = {
      id,
      purpose,
      source,
      instructions,
      scope,
      match: scope === 'project' ? '' : match,
      framework,
      critical,
      rules,
    }

    const existing = currentData.skills.find((s) => s.id === id)
    const previousVersion = existing ? existing.version : 0

    const confirmMsg = isNew
      ? '새 구현 규칙 "' + id + '"을(를) 승인 요청하시겠습니까?'
      : '규칙 "' +
        id +
        '"을(를) v' +
        (previousVersion + 1) +
        '(으)로 수정 승인 요청하시겠습니까?'

    if (!window.confirm(confirmMsg)) return

    task(async () => {
      await render(
        await api('approveSkill', {
          approve: true,
          previous: previousVersion,
          skill: skillData,
          disable: false,
        }),
      )
      editingSkill = null
      draw()
    })
  }

  function handleDisable(skill) {
    if (
      !window.confirm(
        '규칙 "' +
          skill.id +
          '"을(를) 비활성화하시겠습니까? 기존 검증에는 영향을 주지 않습니다.',
      )
    )
      return

    task(async () => {
      await render(
        await api('approveSkill', {
          approve: true,
          previous: skill.version,
          skill: { id: skill.id },
          disable: true,
        }),
      )
      editingSkill = null
      draw()
    })
  }

  return function refresh(data, n) {
    showPanel(data, n)
  }
}
