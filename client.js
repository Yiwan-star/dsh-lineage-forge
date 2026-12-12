/**
 * @local/lineage-forge — Client half.
 *
 * 右侧边栏「逻辑谱系 · 发散推演台」面板：
 * - 3D 逻辑谱系图（可旋转/缩放/点选来源节点）
 * - 书写框（因为A所以推论B）→ 父AI生成注入文本 → 人类复核 → 派发子个体 → 父AI审计 → 拟合节点
 * - 半截推理记录、每周自检报告、记分板
 */
window.__ModuleLoader__.load({
  id: '@local/lineage-forge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const useState = React.useState
    const useEffect = React.useEffect
    const useRef = React.useRef
    const useMemo = React.useMemo
    const useCallback = React.useCallback

    const API = '/api/lineage-forge'
    const TAB_ID = 'lineage-forge'
    const TAB_KIND = 'lineage-forge'

    async function rpc(action, payload) {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ action }, payload || {})),
      })
      let data = null
      try { data = await res.json() } catch (e) { data = null }
      if (!data) throw new Error('HTTP ' + res.status + '：响应不是 JSON')
      if (!res.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + res.status))
      return data
    }

    const CSS = [
      '.lf-root{display:flex;flex-direction:column;height:100%;min-height:0;font-size:12px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);}',
      '.lf-bar{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;}',
      '.lf-score{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--dsw-alias-state-business-primary);font-weight:600;}',
      '.lf-seg{display:flex;gap:2px;padding:4px 8px;border-bottom:1px solid var(--dsw-alias-border-l2);flex:none;}',
      '.lf-tab{border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);border-radius:6px;padding:3px 8px;cursor:pointer;font-size:12px;}',
      '.lf-tab:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.lf-tab[data-on="1"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l3);}',
      '.lf-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;}',
      '.lf-graphwrap{position:relative;flex:none;height:46%;min-height:250px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);}',
      '.lf-canvas{display:block;width:100%;height:100%;cursor:grab;}',
      '.lf-canvas[data-drag="1"]{cursor:grabbing;}',
      '.lf-hint{position:absolute;left:8px;bottom:6px;color:var(--dsw-alias-label-tertiary);font-size:10px;pointer-events:none;display:flex;align-items:center;gap:4px;flex-wrap:wrap;}',
      '.lf-legend{display:inline-flex;align-items:center;gap:4px;margin-left:10px;color:var(--dsw-alias-label-tertiary);}',
      '.lf-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-left:6px;}',
      '.lf-dot-human{background:#6fa8ff;}',
      '.lf-dot-ai{background:#43e0a0;}',
      '.lf-dot-ai-bad{background:transparent;border:1px dashed #8f9bb0;}',
      '.lf-dot-warn{background:#ffc861;}',
      '.lf-badge{position:absolute;right:8px;top:6px;display:flex;gap:6px;font-size:10px;color:var(--dsw-alias-label-tertiary);}',
      '.lf-sec{padding:8px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.lf-sec h4{margin:0 0 6px;font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;}',
      '.lf-ta{width:100%;box-sizing:border-box;min-height:58px;resize:vertical;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:6px 8px;font-size:12px;line-height:1.5;font-family:inherit;}',
      '.lf-ta:focus{outline:none;border-color:var(--dsw-alias-state-business-primary);}',
      '.lf-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center;}',
      '.lf-btn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-card-fill);color:var(--dsw-alias-label-primary);border-radius:6px;padding:4px 9px;cursor:pointer;font-size:12px;}',
      '.lf-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.lf-btn:disabled{opacity:.45;cursor:default;}',
      '.lf-btn[data-primary="1"]{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);border-color:transparent;}',
      '.lf-btn[data-danger="1"]{color:var(--dsw-alias-state-error-primary);}',
      '.lf-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:1px 8px;color:var(--dsw-alias-label-secondary);font-size:11px;}',
      '.lf-card{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:7px 8px;margin-bottom:6px;background:var(--dsw-alias-card-fill);}',
      '.lf-card[data-tone="bad"]{border-color:var(--dsw-alias-state-error-primary);}',
      '.lf-card[data-tone="ok"]{border-color:var(--dsw-alias-state-success-primary);}',
      '.lf-card[data-tone="warn"]{border-color:var(--dsw-alias-state-warn-primary);}',
      '.lf-k{color:var(--dsw-alias-label-tertiary);font-size:11px;}',
      '.lf-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;white-space:pre-wrap;word-break:break-word;}',
      '.lf-err{color:var(--dsw-alias-state-error-primary);}',
      '.lf-ok{color:var(--dsw-alias-state-success-primary);}',
      '.lf-warn{color:var(--dsw-alias-state-warn-primary);}',
      '.lf-list{display:flex;flex-direction:column;gap:4px;}',
      '.lf-item{display:flex;gap:6px;align-items:flex-start;cursor:pointer;border-radius:6px;padding:4px 6px;}',
      '.lf-item:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.lf-item[data-on="1"]{background:var(--dsw-alias-interactive-bg-hover);}',
      '.lf-dot{width:7px;height:7px;border-radius:50%;margin-top:4px;flex:none;}',
      '.lf-num{width:56px;}',
      '.lf-empty{color:var(--dsw-alias-label-tertiary);padding:10px 0;text-align:center;}',
      '.lf-sticky{position:sticky;bottom:0;}',
    ].join('\n')

    function Styles() {
      return h('style', { 'data-plugin': 'lineage-forge' }, CSS)
    }

    const COLORS = {
      ok: 'var(--dsw-alias-state-success-primary)',
      bad: 'var(--dsw-alias-state-error-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      brand: 'var(--dsw-alias-state-business-primary)',
      dim: 'var(--dsw-alias-label-tertiary)',
      text: 'var(--dsw-alias-label-primary)',
    }

    // canvas 不吃 CSS 变量，2D 绘制单独用实色（深底浅字，保证可读）
    const INK = {
      bg: 'rgba(9,11,16,0.82)',
      grid: 'rgba(120,140,170,0.10)',
      edge: 'rgba(150,168,196,0.62)',
      edgeBad: 'rgba(255,110,110,0.72)',
      ok: '#43e0a0',
      bad: '#ff6b6b',
      warn: '#ffc861',
      brand: '#6fa8ff',
      text: '#e8eef7',
      dim: '#8f9bb0',
    }

    /* ---------------- 布局与投影 ---------------- */

    function computeLayout(doc) {
      if (!doc) return []
      const nodes = []
      const byId = new Map()
      const origin = Object.assign({}, doc.origin, { depth: 0, kind: 'origin' })
      origin.claim = origin.claim || '（尚未设置起点）'
      nodes.push(origin)
      byId.set(origin.id, origin)

      const remaining = doc.nodes.slice()
      let guard = 0
      while (remaining.length > 0 && guard < 500) {
        guard += 1
        let progressed = false
        for (let i = remaining.length - 1; i >= 0; i -= 1) {
          const n = remaining[i]
          const sources = Array.isArray(n.sources) ? n.sources : []
          const known = sources.filter(s => byId.has(s))
          if (known.length === sources.length) {
            const depth = known.length > 0 ? Math.max.apply(null, known.map(s => byId.get(s).depth)) + 1 : 1
            const item = Object.assign({}, n, { depth })
            byId.set(n.id, item)
            nodes.push(item)
            remaining.splice(i, 1)
            progressed = true
          }
        }
        if (!progressed) break
      }
      for (const n of remaining) {
        const item = Object.assign({}, n, { depth: 1 })
        byId.set(n.id, item)
        nodes.push(item)
      }

      // 目标点：人类设了才画，作为图上的一个真实图元（空心虚线圈），不是角落一行字
      if (doc.target && doc.target.claim) {
        const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0)
        nodes.push({
          id: '__target__',
          kind: 'target',
          label: '目标',
          claim: String(doc.target.claim),
          depth: maxDepth + 1,
          sources: [],
          checks: [],
        })
      }

      // 跨节点一致性：同类逻辑错误在几个节点上重复出现？算一遍全局计数挂到节点上
      const kindNodes = new Map()
      for (const n of nodes) {
        if (n.kind !== 'node') continue
        const kinds = Array.isArray(n.errorKinds) ? n.errorKinds : []
        for (const k of kinds) {
          if (!k || k === '无') continue
          if (!kindNodes.has(k)) kindNodes.set(k, [])
          kindNodes.get(k).push(n.label || n.id)
        }
      }
      for (const n of nodes) {
        const kinds = Array.isArray(n.errorKinds) ? n.errorKinds : []
        const repeated = kinds.filter(k => (kindNodes.get(k) || []).length >= 2)
        n.repeatKinds = repeated
        n.repeatCount = repeated.reduce((m, k) => Math.max(m, (kindNodes.get(k) || []).length), 0)
      }
      nodes.kindNodes = kindNodes

      const counters = new Map()
      for (const n of nodes) {
        const d = n.depth
        const idx = counters.get(d) || 0
        counters.set(d, idx + 1)
        const angle = idx * 2.399963 + d * 0.85
        const radius = d === 0 ? 0 : 1.15 + 0.58 * d + idx * 0.34
        n.pos = {
          x: Math.cos(angle) * radius,
          y: d === 0 ? 0 : -1.12 * d,
          z: Math.sin(angle) * radius,
        }
      }
      return nodes
    }

    function project(p, yaw, pitch, zoom, w, hgt) {
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      const x1 = p.x * cy - p.z * sy
      const z1 = p.x * sy + p.z * cy
      const cp = Math.cos(pitch)
      const sp = Math.sin(pitch)
      const y2 = p.y * cp - z1 * sp
      const z2 = p.y * sp + z1 * cp
      const d = 6.5
      const depth = d + z2
      const scale = (Math.max(0.4, depth) === depth ? depth : 0.4)
      const s = (zoom * Math.min(w, hgt) * 0.34) / scale
      return { sx: w / 2 + x1 * s, sy2: hgt / 2 - y2 * s, z: z2, s }
    }

    // 统一相机：自动缩放到全部节点可见 + 把质心移到画布中心（否则深层节点会被画出画布外）
    function buildCamera(nodes, yaw, pitch, userZoom, w, hgt) {
      let maxExtent = 1
      let cx = 0
      let cy = 0
      for (const n of nodes) {
        const q = project(n.pos, yaw, pitch, 1, w, hgt)
        maxExtent = Math.max(maxExtent, Math.hypot(q.sx - w / 2, q.sy2 - hgt / 2))
        cx += q.sx
        cy += q.sy2
      }
      const n0 = Math.max(1, nodes.length)
      cx /= n0
      cy /= n0
      const fit = Math.min(1.6, Math.max(0.5, (Math.min(w, hgt) * 0.6) / maxExtent))
      const z = userZoom * fit
      const tx = -(cx - w / 2) * fit
      const ty = -(cy - hgt / 2) * fit
      const map = new Map()
      for (const n of nodes) {
        const p = project(n.pos, yaw, pitch, z, w, hgt)
        map.set(n.id, { sx: p.sx + tx, sy2: p.sy2 + ty, z: p.z, s: p.s })
      }
      return { map, zoom: z, tx, ty }
    }

    function Graph(props) {
      const doc = props.doc
      const selected = props.selected
      const onPick = props.onPick
      const wrapRef = useRef(null)
      const canvasRef = useRef(null)
      const [size, setSize] = useState({ w: 320, h: 220 })
      const [yaw, setYaw] = useState(0.62)
      const [pitch, setPitch] = useState(0.32)
      const [zoom, setZoom] = useState(1)
      const dragRef = useRef(null)
      const [dragging, setDragging] = useState(false)

      const nodes = useMemo(() => computeLayout(doc), [doc])

      useEffect(() => {
        const el = wrapRef.current
        if (!el || typeof ResizeObserver === 'undefined') return undefined
        const ro = new ResizeObserver(() => {
          const r = el.getBoundingClientRect()
          setSize({ w: Math.max(120, Math.round(r.width)), h: Math.max(120, Math.round(r.height)) })
        })
        ro.observe(el)
        return () => ro.disconnect()
      }, [])

      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const dpr = window.devicePixelRatio || 1
        const w = size.w
        const hgt = size.h
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
          canvas.width = Math.round(w * dpr)
          canvas.height = Math.round(hgt * dpr)
        }
        const ctx2d = canvas.getContext('2d')
        if (!ctx2d) return
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx2d.clearRect(0, 0, w, hgt)

        // 深色底 + 网格，避免节点和壁纸糊在一起
        ctx2d.fillStyle = INK.bg
        ctx2d.fillRect(0, 0, w, hgt)
        ctx2d.strokeStyle = INK.grid
        ctx2d.lineWidth = 1
        for (let gx = 0; gx < w; gx += 40) {
          ctx2d.beginPath()
          ctx2d.moveTo(gx, 0)
          ctx2d.lineTo(gx, hgt)
          ctx2d.stroke()
        }
        for (let gy = 0; gy < hgt; gy += 40) {
          ctx2d.beginPath()
          ctx2d.moveTo(0, gy)
          ctx2d.lineTo(w, gy)
          ctx2d.stroke()
        }

        const cam = buildCamera(nodes, yaw, pitch, zoom, w, hgt)
        const projected = cam.map

        const byId = new Map(nodes.map(n => [n.id, n]))

        // 目标点的虚线：指向当前最深的那些节点（还在往目标走的“前沿”）
        const targetNode = nodes.find(n => n.kind === 'target')
        if (targetNode) {
          const maxD = nodes.reduce((m, n) => (n.kind === 'target' ? m : Math.max(m, n.depth)), 0)
          const tp = projected.get(targetNode.id)
          if (tp) {
            for (const n of nodes) {
              if (n.kind === 'target' || n.depth !== maxD) continue
              const q = projected.get(n.id)
              if (!q) continue
              ctx2d.beginPath()
              ctx2d.setLineDash([3, 4])
              ctx2d.lineWidth = 1.2
              ctx2d.globalAlpha = 0.45
              ctx2d.strokeStyle = INK.warn
              ctx2d.moveTo(q.sx, q.sy2)
              ctx2d.lineTo(tp.sx, tp.sy2)
              ctx2d.stroke()
              ctx2d.setLineDash([])
              ctx2d.globalAlpha = 1
            }
          }
        }

        // 边：带箭头，方向 = 逻辑来源 → 新生节点
        for (const n of nodes) {
          const srcs = Array.isArray(n.sources) ? n.sources : []
          for (const s of srcs) {
            const a = projected.get(s)
            const b = projected.get(n.id)
            if (!a || !b) continue
            const bad = n.status === 'forced'
            ctx2d.strokeStyle = bad ? INK.edgeBad : INK.edge
            ctx2d.lineWidth = bad ? 1.6 : 1.2
            ctx2d.beginPath()
            ctx2d.moveTo(a.sx, a.sy2)
            ctx2d.lineTo(b.sx, b.sy2)
            ctx2d.stroke()
            // 箭头（取靠近终点的位置，避免压住节点）
            const ang = Math.atan2(b.sy2 - a.sy2, b.sx - a.sx)
            const ax = b.sx - Math.cos(ang) * 9
            const ay = b.sy2 - Math.sin(ang) * 9
            const size = 5
            ctx2d.beginPath()
            ctx2d.moveTo(ax, ay)
            ctx2d.lineTo(ax - Math.cos(ang - 0.44) * size, ay - Math.sin(ang - 0.44) * size)
            ctx2d.lineTo(ax - Math.cos(ang + 0.44) * size, ay - Math.sin(ang + 0.44) * size)
            ctx2d.closePath()
            ctx2d.fillStyle = bad ? INK.edgeBad : INK.edge
            ctx2d.fill()
          }
        }

        const ordered = nodes.slice().sort((a, b) => (projected.get(b.id).z - projected.get(a.id).z))
        for (const n of ordered) {
          const p = projected.get(n.id)
          if (!p) continue
          const base = n.kind === 'origin' ? 10 : 7
          const r = Math.max(3, base * Math.min(1.9, p.s / 26))
          const nChecks = Array.isArray(n.checks) ? n.checks : []
          const nAi = nChecks.filter(c => String(c.actor || '').startsWith('ai:'))
          const nHuman = nChecks.find(c => c.actor === 'human')
          const nAiPass = nAi.filter(c => c.verdict === 'pass').length
          const nReject = nAi.filter(c => c.verdict !== 'pass' && c.verdict !== 'partial').length
          // 新语义：无人反对即「一致」；全 pass 才是「无条件一致」（绿且无环）。
          const nAgree = nAi.length > 0 && nReject === 0
          const nAllSupport = nAi.length > 0 && nAiPass === nAi.length
          let fill = INK.ok
          if (n.kind === 'origin') fill = INK.brand
          else if (n.kind === 'target') fill = INK.bg
          else if (n.status === 'forced') fill = INK.bad
          else if (!nAgree || n.status === 'diseased') fill = INK.warn
          // 外发光
          ctx2d.beginPath()
          ctx2d.arc(p.sx, p.sy2, r + 5, 0, Math.PI * 2)
          ctx2d.fillStyle = fill
          ctx2d.globalAlpha = 0.14
          ctx2d.fill()
          ctx2d.globalAlpha = 1
          ctx2d.beginPath()
          ctx2d.arc(p.sx, p.sy2, r, 0, Math.PI * 2)
          ctx2d.fillStyle = fill
          ctx2d.globalAlpha = 0.96
          ctx2d.fill()
          ctx2d.globalAlpha = 1
          ctx2d.lineWidth = 1.5
          ctx2d.strokeStyle = 'rgba(255,255,255,0.55)'
          ctx2d.stroke()

          if (n.kind === 'target') {
            ctx2d.beginPath()
            ctx2d.arc(p.sx, p.sy2, r + 4, 0, Math.PI * 2)
            ctx2d.setLineDash([3, 4])
            ctx2d.lineWidth = 1.8
            ctx2d.strokeStyle = INK.warn
            ctx2d.stroke()
            ctx2d.setLineDash([])
          }

          // ── 逐 actor 判定环：蓝=人类，绿=子个体通过，灰虚=子个体未通过 ──
          // 全员通过时不画环（保持干净）；只要有一环不亮，就必须看得见。
          const humanPass = !!nHuman && nHuman.verdict === 'pass'
          const unanimous = nAllSupport && humanPass
          let ringOuter = r
          if (!unanimous && (nAi.length > 0 || nHuman)) {
            let ringR = r + 3.5
            const drawRing = (color, dashed) => {
              ctx2d.beginPath()
              ctx2d.arc(p.sx, p.sy2, ringR, 0, Math.PI * 2)
              ctx2d.setLineDash(dashed ? [4, 3] : [])
              ctx2d.lineWidth = dashed ? 1.7 : 2.2
              ctx2d.globalAlpha = dashed ? 0.62 : 0.95
              ctx2d.strokeStyle = color
              ctx2d.stroke()
              ctx2d.globalAlpha = 1
              ctx2d.setLineDash([])
              ringR += 4.6
              ringOuter = ringR
            }
            // 内环：人类
            if (nHuman) drawRing(humanPass ? INK.brand : INK.dim, !humanPass)
            // 外环：每个子个体一圈
            for (const c of nAi) {
              const v = c.verdict === 'pass' ? 'ok' : (c.verdict === 'partial' ? 'warn' : 'bad')
              drawRing(v === 'bad' ? INK.dim : (v === 'warn' ? INK.warn : INK.ok), v === 'bad')
            }
            if (n.kind !== 'origin') {
              const nPartial = nAi.filter(c => c.verdict === 'partial').length
              const passTxt = String(nAi.length - nReject) + '/' + String(nAi.length) + (nPartial > 0 ? ' 保留' + String(nPartial) : '') + (humanPass ? '' : ' · 人未过')
              ctx2d.font = '600 9.5px system-ui, sans-serif'
              ctx2d.textAlign = 'center'
              ctx2d.lineWidth = 2.5
              ctx2d.strokeStyle = 'rgba(6,8,12,0.85)'
              ctx2d.strokeText(passTxt, p.sx, p.sy2 + r + 13)
              ctx2d.fillStyle = nAgree ? INK.ok : INK.bad
              ctx2d.fillText(passTxt, p.sx, p.sy2 + r + 13)
            }
          }

          if (selected.has(n.id)) {
            ctx2d.beginPath()
            ctx2d.arc(p.sx, p.sy2, r + 5, 0, Math.PI * 2)
            ctx2d.strokeStyle = INK.warn
            ctx2d.lineWidth = 2
            ctx2d.stroke()
            ctx2d.lineWidth = 1
          }
          const raw = String(n.label || n.claim || '')
          const prefix = n.kind === 'origin' && !/^起点/.test(raw) ? '起点 · ' : ''
          const label = prefix + raw.slice(0, 14)
          ctx2d.font = '600 11.5px system-ui, -apple-system, "Segoe UI", sans-serif'
          ctx2d.textAlign = 'center'
          ctx2d.lineWidth = 3
          ctx2d.strokeStyle = 'rgba(6,8,12,0.85)'
          const labelY = p.sy2 - Math.max(r + 7, ringOuter + 4)
          ctx2d.strokeText(label, p.sx, labelY)
          ctx2d.fillStyle = n.kind === 'origin' ? '#cfe0ff' : INK.text
          ctx2d.fillText(label, p.sx, labelY)

          // 跨节点一致性角标：同类逻辑错误在 n 个节点上重复出现
          if (n.kind === 'node' && n.repeatCount >= 2) {
            const bx = p.sx + r * 0.76
            const by = p.sy2 + r * 0.76
            ctx2d.beginPath()
            ctx2d.arc(bx, by, 6, 0, Math.PI * 2)
            ctx2d.fillStyle = INK.bad
            ctx2d.globalAlpha = 0.96
            ctx2d.fill()
            ctx2d.globalAlpha = 1
            ctx2d.lineWidth = 1.4
            ctx2d.strokeStyle = 'rgba(10,12,18,0.9)'
            ctx2d.stroke()
            ctx2d.font = '700 8.5px system-ui, sans-serif'
            ctx2d.textAlign = 'center'
            ctx2d.fillStyle = '#fff'
            ctx2d.fillText('×' + String(n.repeatCount), bx, by + 3)
          }
        }


        const hud = selected.size > 0 ? '已选来源 ' + selected.size + ' 个，再次点选可取消' : ''
        if (hud) {
          ctx2d.fillStyle = INK.warn
          ctx2d.font = '600 11px system-ui, sans-serif'
          ctx2d.textAlign = 'left'
          ctx2d.fillText(hud, 8, hgt - 8)
        }
      }, [nodes, yaw, pitch, zoom, size, selected, doc])

      const hitTest = useCallback((clientX, clientY) => {
        const canvas = canvasRef.current
        if (!canvas) return null
        const rect = canvas.getBoundingClientRect()
        const x = clientX - rect.left
        const y = clientY - rect.top
        let best = null
        let bestD = 18
        const cam = buildCamera(nodes, yaw, pitch, zoom, size.w, size.h)
        for (const n of nodes) {
          const p = cam.map.get(n.id)
          if (!p) continue
          const d = Math.hypot(p.sx - x, p.sy2 - y)
          if (d < bestD) { bestD = d; best = n }
        }
        return best
      }, [nodes, yaw, pitch, zoom, size])

      const onPointerDown = (e) => {
        dragRef.current = { x: e.clientX, y: e.clientY, yaw, pitch, moved: 0 }
        setDragging(true)
        if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId)
      }
      const onPointerMove = (e) => {
        const d = dragRef.current
        if (!d) return
        const dx = e.clientX - d.x
        const dy = e.clientY - d.y
        d.moved = Math.max(d.moved, Math.abs(dx) + Math.abs(dy))
        setYaw(d.yaw + dx * 0.011)
        setPitch(Math.max(-1.35, Math.min(1.35, d.pitch + dy * 0.008)))
      }
      const onPointerUp = (e) => {
        const d = dragRef.current
        dragRef.current = null
        setDragging(false)
        if (!d) return
        if (d.moved < 5) {
          const hit = hitTest(e.clientX, e.clientY)
          if (hit && hit.kind !== 'target') onPick(hit.id)
        }
      }
      const onWheel = (e) => {
        e.preventDefault()
        setZoom(z => Math.max(0.4, Math.min(3.2, z * (e.deltaY > 0 ? 0.92 : 1.08))))
      }

      return h('div', { className: 'lf-graphwrap', ref: wrapRef },
        h('canvas', {
          className: 'lf-canvas',
          ref: canvasRef,
          'data-drag': dragging ? '1' : '0',
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: () => { dragRef.current = null; setDragging(false) },
          onWheel,
        }),
        h('div', { className: 'lf-badge' },
          h('span', null, '节点 ' + (nodes.length - 1)),
          h('span', null, '景深 ' + zoom.toFixed(2) + 'x'),
        ),
        h('div', { className: 'lf-hint' },
          '拖动旋转 · 滚轮缩放 · 点选来源节点',
          h('span', { className: 'lf-legend' },
            h('i', { className: 'lf-dot lf-dot-human' }), '人类',
            h('i', { className: 'lf-dot lf-dot-ai' }), '子个体过',
            h('i', { className: 'lf-dot lf-dot-ai-bad' }), '子个体未过（虚环）',
            h('i', { className: 'lf-dot lf-dot-warn' }), '分歧通过',
            h('span', { style: { marginLeft: '8px', color: 'var(--dsw-alias-label-tertiary)' } }, '红角标×n = 同类逻辑错误在 n 个节点重复'),
          ),
        ),
      )
    }

    /* ---------------- 主面板 ---------------- */

    function Panel() {
      const [doc, setDoc] = useState(null)
      const [meta, setMeta] = useState({ lineages: [], config: {}, selfCheckDue: false, dataDir: '' })
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [view, setView] = useState('work')

      const [lineageId, setLineageId] = useState('')
      const [statement, setStatement] = useState('')
      const [note, setNote] = useState('')
      const [draft, setDraft] = useState(null)
      const [injection, setInjection] = useState('')
      const [childCount, setChildCount] = useState(2)
      const [sources, setSources] = useState([])
      const [pendingId, setPendingId] = useState('')
      const [review, setReview] = useState(null)
      const [humanNote, setHumanNote] = useState('')
      const [claim, setClaim] = useState('')
      const [label, setLabel] = useState('')
      const [hbQuestion, setHbQuestion] = useState('')
      const [hbCore, setHbCore] = useState('')
      const [originInput, setOriginInput] = useState('')
      const [targetInput, setTargetInput] = useState('')

      const applyState = useCallback((data) => {
        if (!data) return
        setDoc(data.lineage || null)
        setMeta({
          lineages: data.lineages || [],
          config: data.config || {},
          selfCheckDue: data.selfCheckDue === true,
          dataDir: data.dataDir || '',
          personas: data.personas || [],
        })
        if (data.lineage) {
          setLineageId(data.lineage.id)
          setOriginInput(prev => prev || (data.lineage.origin && data.lineage.origin.claim) || '')
          setTargetInput(prev => prev || (data.lineage.target && data.lineage.target.claim) || '')
          const last = data.lineage.pending && data.lineage.pending[data.lineage.pending.length - 1]
          if (last && !pendingId) {
            setPendingId(last.id)
            setReview(last.review || null)
            setInjection(prev => prev || last.injection || '')
            setStatement(prev => prev || last.humanStatement || '')
          }
        }
      }, [pendingId])

      const load = useCallback(async (id) => {
        setError('')
        try {
          const data = await rpc('state', id ? { lineageId: id } : {})
          applyState(data)
          return data
        } catch (err) {
          setError(String(err && err.message || err))
          return null
        }
      }, [applyState])

      useEffect(() => { void load(lineageId || undefined) }, [])

      useEffect(() => {
        const cfg = meta.config || {}
        if (cfg.defaultChildren && childCount === 2) setChildCount(cfg.defaultChildren)
      }, [meta.config])

      const run = useCallback(async (tag, action, payload, after) => {
        setBusy(tag)
        setError('')
        try {
          const data = await rpc(action, Object.assign({ lineageId }, payload || {}))
          if (after) after(data)
          return data
        } catch (err) {
          setError(String(err && err.message || err))
          return null
        } finally {
          setBusy('')
        }
      }, [lineageId])

      const doDraft = (mode) => run('draft', 'draft', {
        statement,
        mode,
        note: mode === 'explain' ? note : '',
      }, (data) => {
        setDraft(data.draft)
        setInjection(data.draft.injection || '')
        setReview(null)
      })

      const doDispatch = () => run('dispatch', 'dispatch', {
        statement,
        injection,
        because: draft ? draft.because : '',
        therefore: draft ? draft.therefore : '',
        skippedAttacks: draft && Array.isArray(draft.skippedAttacks) ? draft.skippedAttacks : [],
        childCount,
        sources,
      }, async (data) => {
        setPendingId(data.pendingId)
        const reviewed = await rpc('review', { lineageId, pendingId: data.pendingId })
        setReview(reviewed.review)
        await load(lineageId)
      })

      const doReview = () => run('review', 'review', { pendingId }, (data) => {
        setReview(data.review)
        void load(lineageId)
      })

      const doRewrite = () => run('rewrite', 'rewrite', { pendingId }, async (data) => {
        setReview(data.review)
        await load(lineageId)
      })

      const doCommit = (verdict) => run('commit', 'commit', {
        pendingId,
        humanVerdict: verdict,
        humanNote,
        claim: claim || (doc ? (doc.pending[doc.pending.length - 1] || {}).therefore : ''),
        label,
        sources,
        force: verdict === 'pass' && (() => {
          const kids = (lastPending && lastPending.children) || []
          const allAgree = kids.length > 0 && kids.every(c => c.stance === 'support')
          const auditOk = !!review && (review.children || []).length > 0 && (review.children || []).every(r => r.verdict === 'pass')
          return !(allAgree && auditOk)
        })(),
      }, async (data) => {
        await load(lineageId)
        if (data && data.committed) {
          setHumanNote('')
          setClaim('')
          setLabel('')
          setDraft(null)
          setReview(null)
          setInjection('')
          setStatement('')
          setPendingId('')
        }
      })

      const toggleSource = useCallback((id) => {
        setSources(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.concat([id]))
      }, [])

      const graphDoc = doc
      const selectedSet = useMemo(() => new Set(sources), [sources])
      const pendingList = doc ? doc.pending.slice().reverse() : []
      const lastPending = doc && doc.pending.length > 0 ? doc.pending[doc.pending.length - 1] : null
      const activeReview = review || (lastPending && lastPending.review) || null
      const maxChildren = (meta.config && meta.config.maxChildren) || 5

      const tabBar = h('div', { className: 'lf-bar' },
        h('strong', { style: { fontSize: '12px' } }, doc ? doc.title : '逻辑谱系'),
        h('span', { className: 'lf-score' }, '得分 ' + (doc && doc.score ? doc.score.value : 0)),
      )

      const lineagePicker = h('div', { className: 'lf-sec' },
        h('div', { className: 'lf-row', style: { marginTop: 0 } },
          h('select', {
            className: 'lf-ta',
            style: { minHeight: '26px', width: 'auto', flex: '1 1 120px' },
            value: lineageId,
            onChange: (e) => { setLineageId(e.target.value); setPendingId(''); setReview(null); setDraft(null); setInjection(''); setSources([]); void load(e.target.value) },
          }, (meta.lineages || []).map(l => h('option', { key: l.id, value: l.id }, l.title + '（' + l.nodes + ' 节点 / ' + l.score + ' 分）'))),
          h('button', {
            className: 'lf-btn',
            disabled: busy !== '',
            onClick: () => run('create', 'create', { title: '新谱系 ' + new Date().toLocaleDateString(), originClaim: originInput }, async (data) => {
              setLineageId(data.lineage.id)
              await load(data.lineage.id)
            }),
          }, '新建谱系'),
        ),
      )

      const originSec = h('div', { className: 'lf-sec' },
        h('h4', null, '起点 / 目标点（人类定）'),
        h('input', {
          className: 'lf-ta',
          style: { minHeight: '26px', marginBottom: '6px' },
          placeholder: '起点命题：这轮推演从这里出发',
          value: originInput,
          onChange: e => setOriginInput(e.target.value),
        }),
        h('input', {
          className: 'lf-ta',
          style: { minHeight: '26px' },
          placeholder: '目标点命题（可留空，表示不设终点）',
          value: targetInput,
          onChange: e => setTargetInput(e.target.value),
        }),
        h('div', { className: 'lf-row' },
          h('button', {
            className: 'lf-btn',
            disabled: busy !== '',
            onClick: () => run('origin', 'origin', { claim: originInput }, async () => { await load(lineageId) }),
          }, '保存起点'),
          h('button', {
            className: 'lf-btn',
            disabled: busy !== '',
            onClick: () => run('target', 'target', { claim: targetInput }, async () => { await load(lineageId) }),
          }, '保存目标'),
          h('button', {
            className: 'lf-btn',
            disabled: busy !== '' || sources.length === 0,
            onClick: () => { setSources([]) },
          }, '清空已选来源'),
        ),
      )

      const workSec = h('div', { className: 'lf-sec' },
        h('h4', null, '书写框 · 因为 A 所以推论 B'),
        h('textarea', {
          className: 'lf-ta',
          placeholder: '例如：因为模型在长上下文中会丢失早期约束，所以推论：把约束重复注入到每一步就能保持一致性。',
          value: statement,
          onChange: e => setStatement(e.target.value),
        }),
        h('div', { className: 'lf-row' },
          h('button', { className: 'lf-btn', disabled: busy !== '' || !statement.trim(), onClick: () => doDraft('first') }, busy === 'draft' ? '生成中…' : '生成注入文本'),
          h('button', { className: 'lf-btn', disabled: busy !== '' || !statement.trim(), onClick: () => doDraft('explain') }, '二次解释并重生成'),
          h('span', { className: 'lf-k' }, '来源节点 ' + (sources.length || '默认上一节点')),
        ),
        h('input', {
          className: 'lf-ta',
          style: { minHeight: '26px', marginTop: '6px' },
          placeholder: '二次解释：哪里没理解对 / 要补充什么',
          value: note,
          onChange: e => setNote(e.target.value),
        }),
        draft && h('div', { className: 'lf-card', 'data-tone': draft.degraded ? 'warn' : undefined, style: { marginTop: '8px' } },
          h('div', { className: 'lf-k' }, '还原'),
          h('div', null, '因为：' + (draft.because || '—')),
          h('div', null, '所以：' + (draft.therefore || '—')),
          (draft.hidden && draft.hidden.length > 0) && h('div', { className: 'lf-k' }, '隐藏前提：' + draft.hidden.join(' / ')),
          draft.openQuestion ? h('div', { className: 'lf-k' }, '最该被攻击的点：' + draft.openQuestion) : null,
          draft.degraded ? h('div', { className: 'lf-warn' }, '降级：模型路由不可用，用的是离线模板') : null,
          (draft.skippedAttacks || []).length > 0
            ? h('div', { className: 'lf-card', 'data-tone': 'warn', style: { marginTop: '6px' } },
                h('div', { className: 'lf-k' }, '父AI考虑过、但没写进注入文本的攻击点（缺席证据，供你审计）'),
                (draft.skippedAttacks || []).map((s, i) => h('div', { key: 'sk' + i }, '· ' + s)),
              )
            : null,
        ),
        h('textarea', {
          className: 'lf-ta',
          style: { marginTop: '8px', minHeight: '104px' },
          placeholder: '注入文本（父AI生成 · 人类复核 · 可改）',
          value: injection,
          onChange: e => setInjection(e.target.value),
        }),
        h('div', { className: 'lf-row' },
          h('span', { className: 'lf-k' }, '子个体'),
          h('input', {
            className: 'lf-ta lf-num',
            type: 'number',
            min: 1,
            max: maxChildren,
            value: childCount,
            onChange: e => setChildCount(Math.max(1, Math.min(maxChildren, Number(e.target.value) || 1))),
            style: { minHeight: '26px' },
          }),
          h('button', {
            className: 'lf-btn',
            'data-primary': '1',
            disabled: busy !== '' || !(injection || '').trim(),
            onClick: doDispatch,
          }, busy === 'dispatch' ? '派发中…' : '审核通过 · 派发子个体'),
        ),
      )

      const reviewSec = h('div', { className: 'lf-sec' },
        h('h4', null, '子个体意见 / 父AI审计'),
        !lastPending && h('div', { className: 'lf-empty' }, '还没有派发记录'),
        lastPending && h('div', { className: 'lf-card' },
          h('div', { className: 'lf-row', style: { marginTop: 0 } },
            h('span', { className: 'lf-chip' }, '第 ' + lastPending.round + ' 轮'),
            h('span', { className: 'lf-chip' }, lastPending.status),
            activeReview ? h('span', { className: 'lf-chip' }, '判罚 ' + String(
              activeReview.children.reduce((s, r) => s + (r.verdict === 'rewrite' ? -5 : 0) + (r.distorted ? -20 : 0), 0)
              - (activeReview.children.some(r => r.verdict === 'rewrite') ? 3 : 0)
            )) : null,
          ),
          (() => {
            const st = (lastPending.children || []).map(c => c.stance)
            if (st.length === 0) return null
            const nRej = st.filter(s => s !== 'support' && s !== 'conditional' && s !== 'partial').length
            const nPar = st.filter(s => s === 'conditional' || s === 'partial').length
            const verdict = nRej > 0
              ? '结论：这条推理不成立 / 有断裂（' + String(nRej) + ' 个反对）'
              : (nPar > 0 ? '结论：这条推理成立（在所列前提内，' + String(nPar) + ' 人补了边界条件）' : '结论：这条推理成立（无条件）')
            const tone = nRej > 0 ? 'bad' : (nPar > 0 ? 'warn' : 'ok')
            return h('div', { className: 'lf-card', 'data-tone': tone, style: { marginTop: '6px' } },
              h('strong', null, verdict),
            )
          })(),
          h('div', { className: 'lf-k', style: { marginTop: '4px' } }, lastPending.humanStatement || ''),
          (() => {
            const hist = lastPending.history || []
            const prev = hist[hist.length - 1]
            if (!prev) return null
            return h('div', { className: 'lf-card', 'data-tone': 'warn', style: { marginTop: '6px' } },
              h('strong', null, '第 ' + prev.round + ' 轮 → 第 ' + lastPending.round + ' 轮：改了什么'),
              h('div', { className: 'lf-k', style: { marginTop: '2px' } }, '注入文本：' + (prev.injection === lastPending.injection ? '未改动' : '已改写')),
              (lastPending.children || []).map((c, i) => {
                const before = (prev.children || []).find(x => x.persona === c.persona)
                if (!before) return null
                const sameLine = (before.verdictLine || '') === (c.verdictLine || '')
                const moved = before.stance !== c.stance
                const color = moved || !sameLine ? COLORS.warn : undefined
                return h('div', { key: 'hv' + i, style: { marginTop: '2px', fontSize: '11px', color } },
                  '· ' + (c.personaName || c.persona) + '：' + before.stance + ' → ' + c.stance + (sameLine ? '（结论未变）' : '（结论已改）'))
              }),
            )
          })(),
          (lastPending.children || []).map((c, i) => {
            const row = activeReview ? (activeReview.children || []).find(r => r.index === i) : null
            const tone = c.stance === 'error' ? 'bad' : (row && row.verdict === 'rewrite' ? 'bad' : (c.stance === 'reject' ? 'warn' : 'ok'))
            return h('div', { className: 'lf-card', key: String(i), 'data-tone': tone },
              h('div', { className: 'lf-row', style: { marginTop: 0 } },
                h('strong', null, c.personaName || c.persona),
                h('span', { className: 'lf-chip' }, c.stance || '?'),
                row ? h('span', { className: 'lf-chip', style: { color: row.verdict === 'rewrite' ? COLORS.bad : COLORS.ok } }, '迎合 ' + row.sycophancy + ' / ' + row.verdict) : null,
              ),
              c.error ? h('div', { className: 'lf-err' }, c.error) : null,
              h('div', null, c.verdictLine || ''),
              c.corePoint ? h('div', { className: 'lf-k', style: { marginTop: '2px' } }, '核心点：' + c.corePoint) : null,
              c.counterexample ? h('div', { className: 'lf-k' }, '反例：' + c.counterexample) : null,
              c.reasoning ? h('div', { className: 'lf-mono', style: { marginTop: '4px' } }, c.reasoning) : null,
              (c.addressed || []).length > 0 && h('div', { style: { marginTop: '6px' } },
                h('div', { className: 'lf-k' }, '逐条对照（' + String((c.addressed || []).filter(a => a.answered !== false).length) + '/' + String((c.addressed || []).length) + ' 条已回应）'),
                (c.addressed || []).map((a, k) => h('div', {
                  key: 'ad' + k,
                  style: { marginTop: '2px', color: a.answered === false ? COLORS.bad : undefined, fontSize: '11px' },
                }, (a.answered === false ? '✗ 跳过 · ' : '✓ ') + (a.point || '') + (a.how ? ' → ' + a.how : ''))),
              ),
              row ? h('div', { className: 'lf-k' }, '逻辑错误：' + (row.errorKind || '无') + (row.errorSentence ? '｜错在：' + row.errorSentence : '')) : null,
              row && row.errorEvidence ? h('div', { className: 'lf-k' }, '为什么算错：' + row.errorEvidence) : null,
              row && row.note ? h('div', { className: 'lf-k' }, '父AI：' + row.note) : null,
              h('div', { className: 'lf-row' },
                h('button', {
                  className: 'lf-btn',
                  'data-danger': row && row.distorted ? '1' : undefined,
                  disabled: busy !== '' || !lastPending,
                  onClick: () => run('review', 'review', { pendingId: lastPending.id, distortionFlag: row && row.distorted ? -1 : i }, (data) => {
                    setReview(data.review)
                    void load(lineageId)
                  }),
                }, row && row.distorted ? '已判父歪曲 -20（点此撤销重算）' : '人类判父歪曲 -20'),
              ),
            )
          }),
          activeReview && activeReview.summary ? h('div', { className: 'lf-k' }, '父AI总结：' + activeReview.summary) : null,
          (lastPending.skippedAttacks || []).length > 0 && h('div', { className: 'lf-card', 'data-tone': 'warn' },
            h('div', { className: 'lf-k' }, '父AI考虑过、但没写进注入文本的攻击点（缺席证据）'),
            (lastPending.skippedAttacks || []).map((s, i) => h('div', { key: 'sk' + i }, '· ' + s)),
          ),
          activeReview && activeReview.distortionEvidence && activeReview.distortionEvidence !== '无'
            ? h('div', { className: 'lf-err' }, '歪曲举证：' + activeReview.distortionEvidence) : null,
          activeReview && (activeReview.children || []).some(r => r.distorted) && (!activeReview.distortionEvidence || activeReview.distortionEvidence === '无')
            ? h('div', { className: 'lf-err' }, '歪曲判定来自人类标记（父AI未自报）：父AI表述与子个体原文方向不一致，-20 双倍。') : null,
        ),
        h('div', { className: 'lf-row' },
          h('button', { className: 'lf-btn', disabled: busy !== '' || !lastPending, onClick: doReview }, '重新审计'),
          h('button', { className: 'lf-btn', 'data-danger': '1', disabled: busy !== '' || !lastPending, onClick: doRewrite }, '责令重写一次'),
        ),
      )

      const commitSec = h('div', { className: 'lf-sec' },
        h('h4', null, '人类裁决（写理由才能入图）'),
        h('input', { className: 'lf-ta', style: { minHeight: '26px' }, placeholder: '节点短标签，如 N3 / 反例修正', value: label, onChange: e => setLabel(e.target.value) }),
        h('textarea', { className: 'lf-ta', style: { marginTop: '6px', minHeight: '48px' }, placeholder: '这一节点成立/不成立的理由（人类自己写）', value: humanNote, onChange: e => setHumanNote(e.target.value) }),
        h('input', { className: 'lf-ta', style: { minHeight: '26px', marginTop: '6px' }, placeholder: '节点命题（默认取「所以」那一半）', value: claim, onChange: e => setClaim(e.target.value) }),
        h('div', { className: 'lf-row' },
          h('button', { className: 'lf-btn', 'data-primary': '1', disabled: busy !== '' || !lastPending, onClick: () => doCommit('pass') }, busy === 'commit' ? '写入中…' : '共同通过 · 写入谱系图'),
          h('button', { className: 'lf-btn', 'data-danger': '1', disabled: busy !== '' || !lastPending, onClick: () => doCommit('reject') }, '人类打回'),
        ),
        h('div', { className: 'lf-k', style: { marginTop: '4px' } }, '子个体没全员同意时点「共同通过」＝人类强行通过：节点变琥珀色（分歧通过，0 分变动）；若父AI审计也判不过（有迎合/被磨平）则标红 -10。图上永远保留逐 actor 判定环，AI 未过的那一环是灰虚线。'),
      )

      const halfSec = h('div', { className: 'lf-sec' },
        h('h4', null, '半截推理 · 当下问题核心点'),
        h('textarea', { className: 'lf-ta', style: { minHeight: '42px' }, placeholder: '现在卡在哪（问题是什么）', value: hbQuestion, onChange: e => setHbQuestion(e.target.value) }),
        h('textarea', { className: 'lf-ta', style: { marginTop: '6px', minHeight: '42px' }, placeholder: '核心点（人类与子个体共同认可的那一句）', value: hbCore, onChange: e => setHbCore(e.target.value) }),
        h('div', { className: 'lf-row' },
          h('button', {
            className: 'lf-btn',
            disabled: busy !== '' || !hbQuestion.trim(),
            onClick: () => run('hb', 'halfbaked', { question: hbQuestion, core: hbCore }, async () => {
              setHbQuestion('')
              setHbCore('')
              await load(lineageId)
            }),
          }, '记录半截推理'),
        ),
        (doc && doc.halfBaked.length > 0) && h('div', { className: 'lf-list', style: { marginTop: '8px' } },
          doc.halfBaked.slice().reverse().map(item => h('div', { className: 'lf-card', key: item.id },
            h('div', null, item.question),
            h('div', { className: 'lf-k' }, '核心点：' + (item.core || '（未填）') + ' · ' + item.by),
          )),
        ),
      )

      const lastCheck = doc && doc.selfChecks && doc.selfChecks.length > 0 ? doc.selfChecks[0] : null
      const checkSec = h('div', { className: 'lf-sec' },
        h('div', { className: 'lf-row', style: { marginTop: 0 } },
          h('h4', { style: { margin: 0 } }, '每周自检'),
          h('button', { className: 'lf-btn', disabled: busy !== '', onClick: () => run('selfcheck', 'selfcheck', {}, async () => { await load(lineageId) }) }, busy === 'selfcheck' ? '检测中…' : '立即自检'),
        ),
        meta.selfCheckDue ? h('div', { className: 'lf-warn', style: { marginTop: '4px' } }, '本周自检到期') : null,
        !lastCheck && h('div', { className: 'lf-empty' }, '还没有自检记录'),
        lastCheck && h('div', { key: lastCheck.id },
          h('div', { className: 'lf-k' }, '上次自检 ' + lastCheck.at + ' · 检索模式 ' + (lastCheck.frontier ? lastCheck.frontier.mode : '?')),
          h('div', { className: 'lf-list', style: { marginTop: '6px' } },
            (lastCheck.findings || []).map((f, i) => h('div', { className: 'lf-card', key: 'f' + i, 'data-tone': f.level === 'error' ? 'bad' : (f.level === 'warn' ? 'warn' : undefined) },
              h('div', { className: 'lf-k' }, f.probe + ' · ' + f.level),
              h('div', null, f.text),
            )),
          ),
          (lastCheck.pendingReview || []).length > 0 && h('div', null,
            h('h4', { style: { marginTop: '8px' } }, '待审核候选（检测到疑似可用）'),
            (lastCheck.pendingReview || []).map(item => h('div', { className: 'lf-card', key: item.id, 'data-tone': 'warn' },
              h('div', null, item.title || '（无标题）'),
              h('div', { className: 'lf-k' }, '原理：' + (item.principle || '—')),
              h('div', { className: 'lf-k' }, '可能可用：' + (item.whyUsable || '—')),
              h('div', { className: 'lf-k' }, '验证：' + (item.verify || '—') + ' · 不确定性 ' + (item.uncertainty || '?')),
              h('div', { className: 'lf-row' },
                h('button', {
                  className: 'lf-btn',
                  disabled: busy !== '' || item.status !== 'pending-review',
                  onClick: () => run('approveFrontier', 'approveFrontier', { itemId: item.id, accept: true }, async () => { await load(lineageId) }),
                }, '采纳进半截推理'),
                h('button', {
                  className: 'lf-btn',
                  disabled: busy !== '' || item.status !== 'pending-review',
                  onClick: () => run('dismissFrontier', 'approveFrontier', { itemId: item.id, accept: false }, async () => { await load(lineageId) }),
                }, '忽略'),
                h('span', { className: 'lf-chip' }, item.status + ' · ' + item.source),
              ),
            )),
          ),
        ),
      )

      const scoreSec = h('div', { className: 'lf-sec' },
        h('h4', null, '记分板（父AI 的目标物）'),
        h('div', { className: 'lf-k' }, '当前得分 ' + (doc && doc.score ? doc.score.value : 0) + ' · 数据目录 ' + (meta.dataDir || '')),
        h('div', { className: 'lf-list', style: { marginTop: '6px' } },
          (doc && doc.score ? doc.score.events.slice(-24).reverse() : []).map((ev, i) => h('div', { key: i, style: { display: 'flex', gap: '6px' } },
            h('span', { className: ev.delta >= 0 ? 'lf-ok' : 'lf-err', style: { width: '34px', fontVariantNumeric: 'tabular-nums' } }, (ev.delta > 0 ? '+' : '') + ev.delta),
            h('span', { className: 'lf-k', style: { flex: 1 } }, ev.reason + ' · ' + String(ev.at).slice(11, 19)),
          )),
        ),
        h('div', { className: 'lf-k', style: { marginTop: '6px' } }, '规则：通过入图 +10；全员一次通过 +2；迎合 -5/次；责令重写 -3；歪曲子个体输出 -20/次（双倍）。'),
        (() => {
          const agg = new Map()
          ;(doc ? doc.nodes : []).forEach(n => {
            for (const k of (Array.isArray(n.errorKinds) ? n.errorKinds : [])) {
              if (!k || k === '无') continue
              if (!agg.has(k)) agg.set(k, [])
              agg.get(k).push(n.label || n.id)
            }
          })
          if (agg.size === 0) return h('div', { className: 'lf-empty' }, '还没有记录到逻辑错误（errorKind 全为「无」）')
          return h('div', { style: { marginTop: '8px' } },
            h('h4', null, '逻辑错误分布（跨节点一致性）'),
            Array.from(agg.entries()).sort((a, b) => b[1].length - a[1].length).map(([k, list]) => h('div', { className: 'lf-card', key: k, 'data-tone': list.length >= 2 ? 'warn' : undefined },
              h('div', { className: 'lf-k' }, k + ' · ' + String(list.length) + ' 个节点'),
              h('div', { style: { fontSize: '11px', marginTop: '2px' } }, list.join(' / ')),
            )),
          )
        })(),
      )

      const nodeList = h('div', { className: 'lf-sec' },
        h('h4', null, '谱系节点（点选设为来源）'),
        h('div', { className: 'lf-list' },
          h('div', { className: 'lf-item', 'data-on': selectedSet.has('origin') ? '1' : '0', onClick: () => toggleSource('origin') },
            h('span', { className: 'lf-dot', style: { background: COLORS.brand } }),
            h('span', null, '起点：' + (doc && doc.origin && doc.origin.claim ? doc.origin.claim : '（空）')),
          ),
          (doc ? doc.nodes : []).map(n => {
            const cs = Array.isArray(n.checks) ? n.checks : []
            const ais = cs.filter(c => String(c.actor || '').startsWith('ai:'))
            const aiP = ais.filter(c => c.verdict === 'pass').length
            const hP = !!cs.find(c => c.actor === 'human' && c.verdict === 'pass')
            const ringTxt = ais.length ? ' · 子个体 ' + String(aiP) + '/' + String(ais.length) + (hP ? ' · 人类过' : ' · 人类未过') : ''
            return h('div', {
              className: 'lf-item',
              key: n.id,
              'data-on': selectedSet.has(n.id) ? '1' : '0',
              onClick: () => toggleSource(n.id),
            },
              h('span', { className: 'lf-dot', style: { background: n.status === 'forced' ? COLORS.bad : (aiP === ais.length && ais.length > 0 ? COLORS.ok : COLORS.warn) } }),
              h('span', null, '[' + n.label + '] ' + String(n.claim || '').slice(0, 52) + ringTxt),
            )
          }),
        ),
      )

      let main
      if (view === 'work') {
        main = h(React.Fragment, null, originSec, workSec, reviewSec, commitSec)
      } else if (view === 'half') {
        main = h(React.Fragment, null, halfSec, nodeList)
      } else if (view === 'check') {
        main = h(React.Fragment, null, originSec, checkSec)
      } else {
        main = h(React.Fragment, null, scoreSec, nodeList)
      }

      return h('div', { className: 'lf-root' },
        h(Styles, null),
        tabBar,
        lineagePicker,
        h('div', { className: 'lf-seg' },
          h('button', { className: 'lf-tab', 'data-on': view === 'work' ? '1' : '0', onClick: () => setView('work') }, '推演'),
          h('button', { className: 'lf-tab', 'data-on': view === 'half' ? '1' : '0', onClick: () => setView('half') }, '半截推理'),
          h('button', { className: 'lf-tab', 'data-on': view === 'check' ? '1' : '0', onClick: () => setView('check') }, '自检'),
          h('button', { className: 'lf-tab', 'data-on': view === 'score' ? '1' : '0', onClick: () => setView('score') }, '记分'),
          h('button', { className: 'lf-tab', style: { marginLeft: 'auto' }, onClick: () => void load(lineageId) }, busy ? '…' : '刷新'),
        ),
        h(Graph, { doc: graphDoc, selected: selectedSet, onPick: toggleSource }),
        h('div', { className: 'lf-body' },
          error ? h('div', { className: 'lf-sec lf-err' }, error) : null,
          !doc ? h('div', { className: 'lf-empty' }, '载入中…') : main,
        ),
      )
    }

    function Launcher() {
      return h('button', {
        type: 'button',
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          border: '1px solid var(--dsw-alias-border-l3)',
          background: 'transparent',
          color: 'var(--dsw-alias-label-secondary)',
          borderRadius: '999px',
          padding: '2px 9px',
          fontSize: '11px',
          cursor: 'pointer',
        },
        onClick: (event) => {
          try {
            const ctx2 = event.currentTarget.__lfCtx
            if (ctx2 && ctx2.sidebarRight) ctx2.sidebarRight.openTab(TAB_KIND)
          } catch (e) { /* ignore */ }
        },
        'data-lf-launcher': '1',
        title: '打开逻辑谱系推演台',
      }, '谱系')
    }

    return {
      inject: ['slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => {
          const disposeType = ctx.sidebarRightTabs.register({
            id: TAB_ID,
            kind: TAB_KIND,
            title: () => '逻辑谱系',
            guide: [
              {
                id: 'open',
                title: '逻辑谱系 · 发散推演台',
                description: '3D 逻辑谱系图：人类 + 多个 AI 子个体共同通过一致性检验的节点才入图。',
              },
            ],
          })
          const disposeBody = ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, Panel)
          return () => {
            disposeBody()
            disposeType()
          }
        }))

        ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => {
          const Comp = function ComposerLauncher() {
            const onOpen = useCallback(() => {
              try { ctx.sidebarRight.openTab(TAB_KIND) } catch (e) { /* ignore */ }
            }, [])
            return h('button', {
              type: 'button',
              onClick: onOpen,
              title: '打开逻辑谱系推演台',
              style: {
                border: '1px solid var(--dsw-alias-border-l3)',
                background: 'transparent',
                color: 'var(--dsw-alias-label-secondary)',
                borderRadius: '999px',
                padding: '2px 9px',
                fontSize: '11px',
                cursor: 'pointer',
              },
            }, '谱系推演')
          }
          return ctx.slots.register({ name: 'conversation.composer.dock', id: 'lineage-forge-launcher', order: 12 }, Comp)
        }))
      },
    }
  },
})
