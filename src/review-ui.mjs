// Serialized into the Studio client. All user content goes through textContent.
export function mountReview({
  el,
  api,
  task,
  render,
  host,
  item,
  n,
  qaMode,
  syncQA,
}) {
  if (!item.reviews) return
  const section = el('section', '', host)
  section.className = 'reviewPanel'
  const btn = (parent, text, handler) => {
    const b = el('button', text, parent)
    b.type = 'button'
    b.onclick = handler
    return b
  }
  const save = (action, body) =>
    task(async () => render(await api(action, { item: item.id, ...body })))
  const labels = el('details', '', section)
  el(
    'summary',
    (item.labels.join(' · ') || '미분류') +
      '  /  출처 ' +
      item.refs.length +
      '개',
    labels,
  )
  for (const ref of item.refs)
    el(
      'p',
      [ref.name, ref.location, ref.digest?.slice(0, 10)]
        .filter(Boolean)
        .join(' · '),
      labels,
    )
  if (n.lastSources?.length) {
    const list = el('details', '', labels)
    el('summary', '최근 CLI 전달 자료', list)
    const delivery = {
      'extracted-text': '본문 추출',
      text: '텍스트',
      image: '이미지',
      'link-only': '주소만 전달',
      reference: '참조만 전달',
    }
    for (const s of n.lastSources)
      el(
        'p',
        [s.name, delivery[s.status], s.digest?.slice(0, 10)].join(' · '),
        list,
      )
  }
  const tags = ['기획', '디자인', '개발'].map((tag) => {
    const box = el('label', '', labels),
      c = el('input', '', box)
    c.type = 'checkbox'
    c.value = tag
    c.checked = item.labels.includes(tag)
    box.append(tag)
    return c
  })
  btn(labels, '라벨 저장', () =>
    save('labels', {
      labels: tags.filter((c) => c.checked).map((c) => c.value),
    }),
  )
  if (!qaMode.verify) return
  const kind = qaMode.kind || '전체'
  const statuses = {
    pass: '통과',
    changes: '수정 요청',
    manual: '직접 확인',
    pending: '미검증',
    blocked: '실행 불가',
    fail: '실패',
    stale: '재검사',
  }
  const tabs = el('nav', '', section)
  tabs.setAttribute('aria-label', '검증 유형')
  for (const label of ['전체', '기능', '기획', '디자인']) {
    const b = btn(tabs, label, () => {
      qaMode.kind = label
      syncQA()
    })
    b.setAttribute('aria-pressed', String(label === kind))
    if (label !== '전체') el('small', statuses[item.reviews[label].status], b)
  }
  if (kind === '전체') return
  el('p', item.expected || item.text, section)
  if (kind === '기획')
    el(
      'small',
      '업무 정책과 예외를 확인하세요. 기능 검사와 같은 테스트는 결과를 공유합니다.',
      section,
    )
  if (kind === '디자인') {
    if (!n.designs.length)
      el(
        'p',
        '시안을 첨부하면 같은 크기로 화면을 캡처해 비교할 수 있습니다.',
        section,
      )
    else {
      const variant = el('select', '', section)
      variant.setAttribute('aria-label', '비교할 시안')
      for (const name of n.designs)
        el('option', name.split('/').pop(), variant).value = name
      variant.value = n.designs.includes(qaMode.variant)
        ? qaMode.variant
        : n.designs[0]
      variant.onchange = () => {
        qaMode.variant = variant.value
        syncQA()
      }
      const shot = item.comparisons.find((c) => c.variant === variant.value)
      const compare = btn(section, '화면 캡처 및 비교', () =>
        save('compareFeature', { variant: variant.value }),
      )
      compare.disabled = !n.qa.checks[1].pass
      if (!shot)
        el(
          'p',
          '시안과 현재 화면의 차이를 확인하세요. 연결된 장면이 없으면 직접 확인이 필요합니다.',
          section,
        )
      else {
        el(
          'p',
          shot.label +
            ' · ' +
            shot.width +
            ' × ' +
            shot.height +
            ' · ' +
            (shot.score ? shot.score.changed + ' px 차이' : '직접 확인') +
            ' · ' +
            shot.at,
          section,
        )
        const stage = el('figure', '', section)
        const show = (overlay) =>
          task(async () => {
            const read = async (digest) =>
              (await api('evidence', { digest })).content
            const img = (alt, data, mime = 'png') => {
              const image = el('img', '', stage)
              image.src = 'data:image/' + mime + ';base64,' + data
              image.alt = alt
              return image
            }
            const data = await read(overlay ? shot.design : shot.pair)
            const actual = overlay ? await read(shot.actual) : null
            stage.replaceChildren()
            if (!overlay) {
              img('시안과 실제 화면 비교', data)
              return
            }
            img(
              '시안',
              data,
              variant.value
                .split('.')
                .pop()
                .toLowerCase()
                .replace('jpg', 'jpeg'),
            )
            const layer = img('구현 화면', actual)
            layer.className = 'overlay'
            const slider = el('input', '', stage)
            slider.type = 'range'
            slider.value = '50'
            slider.setAttribute('aria-label', '구현 화면 불투명도')
            slider.oninput = () => {
              layer.style.opacity = String(slider.value / 100)
            }
            slider.oninput()
          })
        btn(section, '나란히 보기', () => show(false))
        btn(section, '겹쳐 보기', () => show(true))
      }
    }
  }
  const list = el('details', '', section)
  const opinions = item.opinions.filter((o) => o.kind === kind)
  el('summary', kind + ' 검수 의견 ' + opinions.length + '개', list)
  for (const o of opinions)
    el(
      'p',
      o.at.slice(0, 10) + ' · ' + statuses[o.status] + ' · ' + o.note,
      list,
    )
  const note = el('textarea', '', list)
  note.placeholder = '확인한 근거나 수정할 부분을 적으세요.'
  note.maxLength = 1000
  const status = el('select', '', list)
  status.setAttribute('aria-label', '직접 검수 결과')
  for (const s of ['manual', 'changes', 'pass'])
    el('option', statuses[s], status).value = s
  btn(list, '의견 기록', () =>
    save('featureReview', {
      kind,
      status: status.value,
      note: note.value,
      variant: qaMode.variant || n.designs[0],
    }),
  )
  el('small', '의견은 자동 테스트 결과를 변경하지 않습니다.', list)
}
export function mountRecords({ panel, data, el, api, task, showStorage }) {
  panel.replaceChildren()
  el('summary', '기록 공유와 보관', panel)
  const versions = el('select', '', panel)
  versions.setAttribute('aria-label', '버전 수 알림')
  for (const n of [10, 25, 50, 100, 0])
    el(
      'option',
      n ? '페이지당 ' + n + '개 버전부터 알림' : '버전 수 알림 끄기',
      versions,
    ).value = String(n)
  versions.value = String(data.historyStorage.versionLimit)
  versions.onchange = () =>
    task(async () => {
      data.historyStorage = await api('historyLimit', {
        versionLimit: Number(versions.value),
      })
      showStorage(data.historyStorage)
    })
  el(
    'p',
    '새 검증 요약은 .intentframe/records에 저장합니다. Git으로 받은 과거 기록은 현재 검증에 반영하지 않습니다. 원문과 첨부, 캡처는 공유 요약에 포함하지 않습니다.',
    panel,
  )
  const page = el('select', '', panel)
  page.setAttribute('aria-label', '기록 페이지')
  for (const n of data.nodes.filter((n) => n.qa))
    el('option', n.id, page).value = n.id
  if (!page.value) return
  const mode = el('select', '', panel)
  mode.setAttribute('aria-label', '캡처 보존 방식')
  for (const [key, title] of [
    ['keep', '모두 보관'],
    ['checkpoints', '최근 5건과 10건마다 보관'],
    ['recent', '최근 5건 보관'],
  ])
    el('option', title, mode).value = key
  const button = (parent, name, fn) => {
    const b = el('button', name, parent)
    b.type = 'button'
    b.onclick = () => task(fn)
    return b
  }
  const action = (operation, extra) =>
    api('manageHistory', {
      page: page.value,
      mode: mode.value,
      operation,
      ...extra,
    })
  const fmt = (bytes) => (bytes / 1024).toFixed(1) + ' KB'
  const draw = async (migrate = false) => {
    const result = await action(migrate ? 'migrate' : 'preview', {
      confirmed: migrate,
    })
    output.replaceChildren()
    el(
      'p',
      result.git +
        ' · 로컬 ' +
        result.local +
        '건 · 공유 요약 ' +
        result.records.length +
        '건',
      output,
    )
    const records = el('details', '', output)
    el('summary', '과거 기록 보기', records)
    for (const r of result.records) {
      el(
        'p',
        [
          r.at.slice(0, 10),
          r.type,
          r.review,
          r.item,
          r.status,
          r.value,
          r.excerpt,
          ...(r.outcomes || []).map((i) => i.id + ' ' + i.status),
        ]
          .filter((v) => v !== undefined)
          .join(' · '),
        records,
      )
    }
    if (result.notes.length) {
      const choose = el('details', '', output)
      el('summary', '검수 의견과 기술 결정 중 공유할 문장 선택', choose)
      el(
        'p',
        '선택한 문장이 Git 공유 폴더에 그대로 기록됩니다. 개인정보와 비밀값이 없는지 직접 확인하세요.',
        choose,
      )
      for (const note of result.notes) {
        el('p', note.item + ' · ' + note.excerpt, choose)
        button(choose, '이 문장만 공유 폴더에 기록', async () => {
          if (!confirm('민감한 내용이 없는지 확인했나요?\n' + note.excerpt))
            return
          await action('share', { ...note, confirmed: true })
          await draw()
        })
      }
    }
    button(output, '이전 기록 요약 생성', async () => {
      if (
        confirm(
          '이전 기록의 일시, 요구사항 ID, 버전, 결과와 파일 해시를 공유 폴더에 추가합니다. Git 제외 규칙은 유지합니다.',
        )
      )
        await draw(true)
    })
    el(
      'p',
      '정리 후보 ' +
        result.entries.length +
        '개 · ' +
        fmt(result.bytes) +
        ' · 한 번에 최대 12 MB. 최신 장면과 참조된 근거, 요구사항과 테스트는 유지합니다. 기존 Git 이력과 용량은 바뀌지 않습니다.',
      output,
    )
    for (const e of result.entries)
      el(
        'p',
        e.at + ' · ' + e.digest.slice(0, 12) + ' · ' + fmt(e.bytes),
        output,
      )
    if (result.entries.length) {
      const token = result.token
      button(output, '캡처 백업 다운로드', async () => {
        const { backup } = await action('backup', { token })
        const raw = JSON.stringify(backup)
        const link = el('a', '', output)
        link.href = URL.createObjectURL(
          new Blob([raw], { type: 'application/json' }),
        )
        link.download = 'intentframe-captures.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 5000)
        const hash = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(raw),
        )
        const backupHash = Array.from(new Uint8Array(hash), (v) =>
          v.toString(16).padStart(2, '0'),
        ).join('')
        button(output, '백업한 캡처 정리', async () => {
          if (
            !confirm(
              '백업 파일을 안전하게 저장했나요? 표시한 캡처 ' +
                result.entries.length +
                '개를 로컬에서 삭제합니다.',
            )
          )
            return
          await action('prune', { confirmed: true, token, backupHash })
          await refresh()
        })
      })
    }
  }
  button(panel, '공유 상태와 정리 대상 미리보기', () => draw())
  const output = el('section', '', panel)
  const refresh = async () => {
    data.historyStorage = await api('historyLimit', {})
    showStorage(data.historyStorage)
    await draw()
  }
  page.onchange = mode.onchange = () => output.replaceChildren()
  const restore = el('input', '', panel)
  restore.type = 'file'
  restore.accept = '.json'
  restore.setAttribute('aria-label', '캡처 백업 선택')
  button(panel, '백업 복원', async () => {
    const file = restore.files[0]
    if (!file || file.size > 18 * 1024 * 1024)
      throw Error('캡처 백업 파일을 선택하세요.')
    if (!confirm('현재 페이지에서 정리한 캡처를 복원할까요?')) return
    await action('restore', {
      confirmed: true,
      backup: JSON.parse(await file.text()),
    })
    await refresh()
  })
}
