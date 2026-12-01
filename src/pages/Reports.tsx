import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, ChevronDown, Filter, RefreshCw, RotateCcw, X } from 'lucide-react'
import {
  getReportChannels,
  getReportCycles,
  getReportFilterOptions,
  getReportFunnel,
  getReportProbation,
  getReportReasons,
  type ReportChannels,
  type ReportCycles,
  type ReportFilterOptions,
  type ReportFilters,
  type ReportFunnel,
  type ReportProbation,
  type ReportReasons,
} from '../api'
import { cn } from '../utils'

type ReasonKey = 'ARCHIVE' | 'OFFER_REJECT' | 'ONBOARD_ABANDON'

const REASON_TABS: { key: ReasonKey; label: string }[] = [
  { key: 'ARCHIVE', label: '初筛/归档原因' },
  { key: 'OFFER_REJECT', label: 'Offer 拒绝原因' },
  { key: 'ONBOARD_ABANDON', label: '放弃入职原因' },
]

const STAGE_LABEL_MAP: Record<string, string> = {
  RECOMMENDED: '新简历',
  HR_SCREENING: 'HR 初筛',
  DEPT_SCREENING: '部门筛选',
  INTERVIEWING: '面试中',
  OFFERING: 'Offer 中',
  PENDING_ONBOARD: '待入职',
  ONBOARDED: '已入职',
  PROBATION: '试用期',
  ENDED: '已结束',
  ARCHIVED: '已归档',
  UNASSIGNED: '待分配',
  VIRTUAL_POOL: '虚拟池',
}

const FUNNEL_TONES = [
  '#5d6be4',
  '#6d79ea',
  '#7c86ee',
  '#8f7be7',
  '#a974dc',
  '#d98b3e',
  '#28ab80',
  '#19956d',
  '#6c7890',
]

type Drill = { title: string; columns: string[]; rows: (string | number | null)[][] } | null

export function Reports() {
  const [filters, setFilters] = useState<ReportFilters>({})
  const [options, setOptions] = useState<ReportFilterOptions | null>(null)
  const [dimensions, setDimensions] = useState<string[]>(['department'])
  const [reasonType, setReasonType] = useState<ReasonKey>('ARCHIVE')
  const [funnel, setFunnel] = useState<ReportFunnel | null>(null)
  const [channels, setChannels] = useState<ReportChannels | null>(null)
  const [reasons, setReasons] = useState<ReportReasons | null>(null)
  const [probation, setProbation] = useState<ReportProbation | null>(null)
  const [cycles, setCycles] = useState<ReportCycles | null>(null)
  const [drill, setDrill] = useState<Drill>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const hasFilters = Boolean(
    filters.departmentId || filters.recruiterId || filters.requisitionType || filters.from || filters.to,
  )

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([
      getReportFunnel(filters).catch(() => null),
      getReportChannels(filters).catch(() => null),
      getReportReasons(reasonType, filters).catch(() => null),
      getReportProbation(filters).catch(() => null),
      getReportCycles(filters, dimensions).catch(() => null),
    ])
      .then(([nextFunnel, nextChannels, nextReasons, nextProbation, nextCycles]) => {
        setFunnel(nextFunnel)
        setChannels(nextChannels)
        setReasons(nextReasons)
        setProbation(nextProbation)
        setCycles(nextCycles)
        if (!nextFunnel && !nextChannels && !nextCycles) setError('当前角色没有查看这些报表的权限，或后端未连接')
      })
      .finally(() => setLoading(false))
  }, [filters, dimensions, reasonType])

  useEffect(() => {
    getReportFilterOptions().then(setOptions).catch(() => setOptions(null))
  }, [])

  useEffect(load, [load])

  useEffect(() => {
    if (!drill) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrill(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drill])

  const maxFunnel = funnel?.stages[0]?.reached ?? 0
  const interviewedReached = funnel?.stages.find((stage) => stage.key === 'INTERVIEWING')?.reached ?? 0
  const offeringReached = funnel?.stages.find((stage) => stage.key === 'OFFERING')?.reached ?? 0
  const onboardedReached = funnel?.stages.find((stage) => stage.key === 'ONBOARDED')?.reached ?? 0
  const funnelTotal = funnel?.total ?? 0
  const overallOnboardRate = funnelTotal > 0 ? Math.round((onboardedReached / funnelTotal) * 1000) / 10 : null

  const metrics = useMemo(
    () => [
      {
        label: '候选人总量',
        value: `${channels?.total ?? 0}`,
        hint: `流程内 ${funnelTotal} · 待分配 ${funnel?.excluded.pool ?? 0} · 归档 ${funnel?.excluded.archived ?? 0}`,
      },
      {
        label: '进入面试',
        value: `${interviewedReached}`,
        hint: funnelTotal > 0 ? `流程到面率 ${Math.round((interviewedReached / funnelTotal) * 1000) / 10}%` : '暂无流程内候选人',
      },
      {
        label: '发出 Offer',
        value: `${offeringReached}`,
        hint: interviewedReached > 0 ? `面试→Offer ${Math.round((offeringReached / interviewedReached) * 1000) / 10}%` : '尚无进入面试人选',
      },
      {
        label: '平均招聘周期',
        value: cycles?.eligible.average != null ? `${cycles.eligible.average} 天` : '—',
        hint: cycles?.accessible
          ? cycles.eligible.count > 0
            ? `符合口径 ${cycles.eligible.count} 条（中位数 ${cycles.eligible.median ?? '—'} 天）`
            : '暂无已关闭合规需求'
          : '无需求周期查看权限',
      },
      {
        label: '转正率',
        value: probation?.rate != null ? `${probation.rate}%` : '—',
        hint: probation?.total ? `已转正 ${probation.converted} / 已记录结论 ${probation.total}` : '暂无试用期结论记录',
      },
    ],
    [channels, funnel, funnelTotal, interviewedReached, offeringReached, cycles, probation],
  )

  const openFunnelDrill = (stage: string, label: string) => {
    getReportFunnel(filters, stage).then((result) => {
      setDrill({
        title: `漏斗下钻 · ${label}（当前阶段停留 ${result.drill?.total ?? 0} 人）`,
        columns: ['候选人', '职位', '部门', '渠道', '当前阶段'],
        rows: (result.drill?.items ?? []).map((item) => [
          item.name,
          item.jobTitle,
          item.departmentName,
          item.channel,
          STAGE_LABEL_MAP[item.stage] ?? item.stage,
        ]),
      })
    })
  }

  const openChannelDrill = (key: string, label: string) => {
    getReportChannels(filters, key).then((result) => {
      setDrill({
        title: `渠道下钻 · ${label}`,
        columns: ['候选人', '职位', '部门', '渠道', '当前阶段'],
        rows: (result.drill?.items ?? []).map((item) => [
          item.name,
          item.jobTitle,
          item.departmentName,
          item.channel,
          STAGE_LABEL_MAP[item.stage] ?? item.stage,
        ]),
      })
    })
  }

  const openReasonDrill = (key: string, label: string) => {
    getReportReasons(reasonType, filters, key).then((result) => {
      setDrill({
        title: `${result.label} · ${label}`,
        columns: ['候选人', '职位', '时间', '说明'],
        rows: (result.drill?.items ?? []).map((item) => [item.name, item.jobTitle, item.at?.slice(0, 10) ?? null, item.detail]),
      })
    })
  }

  const openProbationDrill = (key: string, label: string) => {
    getReportProbation(filters, key).then((result) => {
      setDrill({
        title: `转正下钻 · ${label}`,
        columns: ['候选人', '职位', '是否转正', '转正时间'],
        rows: (result.drill?.items ?? []).map((item) => [item.name, item.jobTitle, item.converted ? '已转正' : '未通过', item.at?.slice(0, 10) ?? null]),
      })
    })
  }

  const openCycleDrill = (key: string, labels: string[]) => {
    getReportCycles(filters, dimensions, key).then((result) => {
      setDrill({
        title: `周期下钻 · ${labels.join(' / ')}`,
        columns: ['需求', '部门', '招聘负责人', '需求类型', '开始招聘', '关闭', '周期（天）'],
        rows: (result.drill?.items ?? []).map((item) => [item.title, item.departmentName, item.recruiterName, item.requisitionType, item.recruitmentStartDate, item.closedAt, item.cycleDays]),
      })
    })
  }

  return (
    <div className="page-stack reports-page">
      <div className="page-title-row">
        <div>
          <div className="eyebrow">数据中心 <span className="eyebrow-separator">·</span> 真实权限内数据</div>
          <h2>招聘数据</h2>
          <p>所有指标均按当前登录权限实时汇总，支持按部门、负责人、需求类型及时间区间筛选并下钻明细。</p>
        </div>
        <div className="page-title-actions">
          {hasFilters && (
            <button className="button button-secondary" onClick={() => setFilters({})}>
              <RotateCcw size={14} />重置筛选
            </button>
          )}
          <button className="button button-secondary" onClick={load} disabled={loading}>
            <RefreshCw size={15} />刷新
          </button>
        </div>
      </div>

      <section className="panel reports-filter-card">
        <div className="reports-filter-head">
          <span className="reports-filter-label"><Filter size={13} />筛选条件</span>
          <small>部门 / 招聘负责人 / 需求类型 / 时间段可组合过滤全部图表</small>
        </div>
        <div className="reports-filter-grid">
          <label className="date-range">
            <select
              value={filters.departmentId ?? ''}
              onChange={(event) => setFilters({ ...filters, departmentId: event.target.value || undefined })}
            >
              <option value="">全部部门</option>
              {(options?.departments ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="date-range">
            <select
              value={filters.recruiterId ?? ''}
              onChange={(event) => setFilters({ ...filters, recruiterId: event.target.value || undefined })}
            >
              <option value="">全部招聘负责人</option>
              {(options?.recruiters ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="date-range">
            <select
              value={filters.requisitionType ?? ''}
              onChange={(event) => setFilters({ ...filters, requisitionType: event.target.value === '__unfilled__' ? '__unfilled__' : event.target.value || undefined })}
            >
              <option value="">全部需求类型</option>
              {(options?.requisitionTypes ?? []).map((item) => (
                <option key={item} value={item === '未填写' ? '__unfilled__' : item}>{item}</option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="date-range">
            <input type="date" value={filters.from ?? ''} onChange={(event) => setFilters({ ...filters, from: event.target.value || undefined })} />
            <span className="date-range-sep">至</span>
            <input type="date" value={filters.to ?? ''} onChange={(event) => setFilters({ ...filters, to: event.target.value || undefined })} />
          </label>
        </div>
        {error && <div className="empty-hint" style={{ paddingTop: 10 }}>{error}</div>}
      </section>

      <div className="report-metrics">
        {metrics.map((metric) => (
          <div className="report-metric" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.hint}</small>
          </div>
        ))}
      </div>

      <div className="reports-grid">
        <section className="panel funnel-panel">
          <div className="panel-header">
            <div>
              <h3>招聘漏斗</h3>
              <p>{funnel?.denominator ?? '正在加载'}</p>
            </div>
            <div className="funnel-header-pills">
              {overallOnboardRate != null && (
                <span className="count-pill" title="已入职 / 流程内总数">全程入职率 {overallOnboardRate}%</span>
              )}
              {funnel && <span className="count-pill">流程内 {funnel.total} 人</span>}
            </div>
          </div>

          <div className="funnel-stage-table">
            <div className="funnel-stage-head">
              <span>阶段</span>
              <span className="funnel-head-center">推进漏斗（点击行查看该阶段人选）</span>
              <span className="funnel-head-num">到达</span>
              <span className="funnel-head-conv">较上步转化</span>
            </div>
            {(funnel?.stages ?? []).map((stage, index) => {
              const widthPct = maxFunnel > 0 && stage.reached > 0
                ? Math.max((stage.reached / maxFunnel) * 100, 12)
                : 0
              const color = FUNNEL_TONES[index] ?? FUNNEL_TONES[FUNNEL_TONES.length - 1]
              return (
                <button
                  type="button"
                  key={stage.key}
                  className={cn('funnel-stage-row', stage.reached === 0 && 'is-zero')}
                  onClick={() => openFunnelDrill(stage.key, stage.label)}
                  title={`${stage.label}：累计到达 ${stage.reached} 人，当前停留 ${stage.inStage} 人`}
                >
                  <div className="funnel-stage-name">
                    <span>{stage.label}</span>
                    {stage.inStage > 0 && <em className="funnel-instage-tag">停留 {stage.inStage}</em>}
                  </div>
                  <div className="funnel-bar-track">
                    {widthPct > 0 ? (
                      <div
                        className="funnel-bar-fill"
                        style={{ width: `${widthPct}%`, background: `linear-gradient(90deg, ${color}, ${color}cc)` }}
                      >
                        <span>{Math.round((stage.reached / maxFunnel) * 100)}%</span>
                      </div>
                    ) : (
                      <span className="funnel-bar-empty" aria-hidden="true" />
                    )}
                  </div>
                  <strong className="funnel-stage-count">{stage.reached} 人</strong>
                  <div className="funnel-stage-conv">
                    {index === 0 ? (
                      <span className="funnel-conv-base">基准</span>
                    ) : stage.conversionFromPrevious != null ? (
                      <span className="funnel-conv-pill">{stage.conversionFromPrevious}%</span>
                    ) : (
                      <span className="funnel-conv-muted">—</span>
                    )}
                  </div>
                </button>
              )
            })}
            {!funnel?.stages.length && (
              <div className="empty-hint">{loading ? '正在加载漏斗数据…' : '暂无流程内候选人'}</div>
            )}
          </div>

          <div className="panel-footer-link">
            <span>
              已排除：已归档 <strong>{funnel?.excluded.archived ?? 0}</strong> 人、待分配池 <strong>{funnel?.excluded.pool ?? 0}</strong> 人
            </span>
            {(funnel?.excluded.pool ?? 0) > 0 && (
              <span>待分配池简历需在「简历入场 → 待分配池」分配职位后进入漏斗</span>
            )}
          </div>
        </section>

        <section className="panel source-panel">
          <div className="panel-header">
            <div><h3>渠道分布</h3><p>{channels?.denominator ?? '正在加载'}</p></div>
            {channels && <span className="count-pill">共 {channels.total} 人</span>}
          </div>
          <div className="reports-section-body">
            {(channels?.rows ?? []).map((row) => (
              <button
                key={row.key}
                className="channel-item"
                onClick={() => openChannelDrill(row.key, row.label)}
              >
                <div className="channel-item-top">
                  <strong>{row.label}</strong>
                  <span>
                    <b>{row.total}</b> 人{row.share != null ? `（${row.share}%）` : ''}
                  </span>
                </div>
                <div className="channel-bar-track">
                  <i style={{ width: `${Math.max(row.share ?? 0, row.total > 0 ? 4 : 0)}%` }} />
                </div>
                <div className="channel-item-meta">
                  面试 {row.interviewed} · Offer {row.offered} · 入职 {row.onboarded} · 归档 {row.archived}
                </div>
              </button>
            ))}
            {!channels?.rows.length && <div className="empty-hint">暂无渠道数据</div>}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div><h3>三类原因</h3><p>{reasons?.denominator ?? '正在加载'}；“未填写”单列统计</p></div>
          <div className="button-row" style={{ margin: 0 }}>
            {REASON_TABS.map((tab) => (
              <button
                key={tab.key}
                className={cn('button button-sm', reasonType === tab.key ? 'button-primary' : 'button-secondary')}
                onClick={() => setReasonType(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="reports-section-body">
          {(reasons?.rows ?? []).map((row) => (
            <button key={row.key} className="today-item" onClick={() => openReasonDrill(row.key, row.label)}>
              <span className="today-item-copy">
                <strong>{row.label}{row.unfilled ? '（未填写）' : ''}</strong>
                <span>占比 {row.share ?? 0}%</span>
              </span>
              <strong>{row.count} 人</strong>
            </button>
          ))}
          {!reasons?.rows.length && <div className="empty-hint" style={{ padding: '14px 19px 18px' }}>该口径下暂无原因记录</div>}
        </div>
      </section>

      <div className="reports-grid second">
        <section className="panel dept-efficiency">
          <div className="panel-header">
            <div><h3>转正率</h3><p>{probation?.denominator ?? '正在加载'}</p></div>
            {probation && <span className="count-pill">{probation.rate != null ? `${probation.rate}%` : '暂无结论'}</span>}
          </div>
          <div className="efficiency-head"><span>部门</span><span>人数</span><span>已转正</span><span>转正率</span><span>操作</span></div>
          {(probation?.rows ?? []).map((row) => (
            <div className="efficiency-row" key={row.key}>
              <span>{row.label}</span>
              <span>{row.total}</span>
              <span>{row.converted}</span>
              <span><span className="eff-bar"><i style={{ width: `${row.rate ?? 0}%`, background: '#18A77A' }} /></span><small>{row.rate ?? 0}%</small></span>
              <button className="text-button" onClick={() => openProbationDrill(row.key, row.label)}>查看</button>
            </div>
          ))}
          {!probation?.rows.length && <div className="empty-hint">暂无试用期结论记录</div>}
          <div className="panel-footer-link">
            <span>整体转正：已转正 <strong>{probation?.converted ?? 0}</strong> / 已记录结论 <strong>{probation?.total ?? 0}</strong></span>
            <strong>{probation?.rate != null ? `${probation.rate}%` : '—'}</strong>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div><h3>招聘周期</h3><p>{cycles?.accessible ? cycles.denominator : cycles?.note ?? '正在加载'}</p></div>
            {cycles?.accessible && <span className="count-pill">符合口径 {cycles.eligible.count} 条</span>}
          </div>
          <div className="reports-dimensions">
            {(options?.dimensions ?? []).map((dimension) => {
              const active = dimensions.includes(dimension.key)
              return (
                <button
                  key={dimension.key}
                  className={cn('button button-sm', active ? 'button-primary' : 'button-secondary')}
                  onClick={() =>
                    setDimensions((current) =>
                      current.includes(dimension.key)
                        ? current.filter((item) => item !== dimension.key)
                        : [...current, dimension.key],
                    )
                  }
                >
                  {dimension.label}
                </button>
              )
            })}
          </div>
          {cycles?.accessible ? (
            <>
              <div className="cycle-efficiency-head">
                <span>维度组合</span><span>需求数</span><span>均值</span><span>中位数</span><span>最长/最短</span><span>操作</span>
              </div>
              {cycles.rows.map((row) => (
                <div className="cycle-efficiency-row" key={row.key}>
                  <span>{row.labels.join(' / ')}</span>
                  <span>{row.summary.count}</span>
                  <span>{row.summary.average ?? '—'}</span>
                  <span>{row.summary.median ?? '—'}</span>
                  <span>{row.summary.max ?? '—'} / {row.summary.min ?? '—'}</span>
                  <button className="text-button" onClick={() => openCycleDrill(row.key, row.labels)}>查看</button>
                </div>
              ))}
              {!cycles.rows.length && <div className="empty-hint">该口径下暂无已关闭需求</div>}
              <div className="cycle-efficiency-row cycle-total-row">
                <span>全部符合口径</span>
                <span>{cycles.eligible.count}</span>
                <span>{cycles.eligible.average ?? '—'}</span>
                <span>{cycles.eligible.median ?? '—'}</span>
                <span>{cycles.eligible.max ?? '—'} / {cycles.eligible.min ?? '—'}</span>
                <span />
              </div>
              <div className="reports-note" style={{ margin: '10px 15px 14px' }}>
                计算口径：{cycles.formula}；排除进行中 {cycles.excluded?.active ?? 0} 条、本期不补录存量 {cycles.excluded?.ineligible ?? 0} 条、缺日期 {cycles.excluded?.missingDate ?? 0} 条、关闭早于开始 {cycles.excluded?.closedBeforeStart ?? 0} 条、时间段外 {cycles.excluded?.outOfPeriod ?? 0} 条
              </div>
            </>
          ) : (
            <div className="empty-hint">{cycles?.note ?? '当前角色没有招聘需求查看权限'}</div>
          )}
        </section>
      </div>

      <div className="reports-note">
        <BarChart3 size={14} />
        <span>分母与时间口径随各报表返回；周期按需求级自然日差计算，同日计 1 天；报表按权限内真实统计展示。</span>
      </div>

      {drill && (
        <div className="modal-backdrop" onClick={() => setDrill(null)}>
          <section className="modal modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="panel-header" style={{ borderBottom: '1px solid var(--line)' }}>
              <div><h3>{drill.title}</h3><p>最多展示 500 条明细，按 Esc 或点击遮罩关闭</p></div>
              <button className="icon-button" onClick={() => setDrill(null)} aria-label="关闭"><X size={16} /></button>
            </div>
            <div className="intake-table-wrap" style={{ maxHeight: '62vh', overflowY: 'auto', padding: '0 19px 18px' }}>
              <table className="admin-table">
                <thead>
                  <tr>{drill.columns.map((column) => <th key={column}>{column}</th>)}</tr>
                </thead>
                <tbody>
                  {drill.rows.map((row, index) => (
                    <tr key={index}>
                      {row.map((cell, cellIndex) => <td key={cellIndex}>{cell ?? '—'}</td>)}
                    </tr>
                  ))}
                  {!drill.rows.length && (
                    <tr><td colSpan={drill.columns.length} className="empty-inline">该环节暂无明细记录</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
