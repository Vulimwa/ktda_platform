import { useEffect, useMemo, useState } from 'react'
import { apiMutation, apiRequest } from '../auth/api.jsx'

const relationEndpoints = {
  batch: '/api/v1/processing/batches/',
  buying_centre: '/api/v1/geography/buying-centres/',
  collection_record: '/api/v1/collections/records/',
  county: '/api/v1/geography/counties/',
  default_driver: '/api/v1/logistics/drivers/',
  driver: '/api/v1/logistics/drivers/',
  factory: '/api/v1/geography/factories/',
  farmer: '/api/v1/farmers/farmers/',
  home_factory: '/api/v1/geography/factories/',
  production_record: '/api/v1/processing/production/',
  role: '/api/v1/accounts/roles/',
  route: '/api/v1/logistics/routes/',
  sale: '/api/v1/finance/tea-sales/',
  tea_lot: '/api/v1/processing/tea-lots/',
  trip: '/api/v1/logistics/trips/',
  user: '/api/v1/accounts/users/',
  vehicle: '/api/v1/logistics/vehicles/',
}

function relatedLabel(record) {
  return record.name
    || record.full_name
    || record.registration
    || record.farmer_number
    || record.code
    || `Record ${record.id}`
}

function inputType(field) {
  if (field.type === 'date' || field.type === 'time' || field.type === 'datetime') {
    return field.type === 'datetime' ? 'datetime-local' : field.type
  }
  if (['integer', 'decimal', 'float'].includes(field.type)) return 'number'
  return 'text'
}

function initialValue(field, record) {
  const value = record?.[field.name] ?? field.default ?? ''
  if (field.type === 'object' && typeof value === 'object') {
    return JSON.stringify(value, null, 2)
  }
  return String(value)
}

export default function ResourceEditor({
  endpoint,
  title,
  record,
  mode = 'edit',
  canWrite,
  actionLabel,
  actionDescription,
  transition,
  onClose,
  onSaved,
}) {
  const [fields, setFields] = useState([])
  const [choices, setChoices] = useState({})
  const [values, setValues] = useState(() => Object.fromEntries(
    (transition?.fields ?? []).map((field) => [field.name, field.value ?? '']),
  ))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!['deactivate', 'transition'].includes(mode))
  const [saving, setSaving] = useState(false)

  const method = ['create', 'transition'].includes(mode) ? 'POST' : 'PATCH'
  const resourceUrl = record?.id
    ? `${endpoint}${record.id}/${mode === 'transition' ? `${transition.action}/` : ''}`
    : endpoint

  useEffect(() => {
    if (!canWrite || ['deactivate', 'transition'].includes(mode)) return undefined

    const controller = new AbortController()
    apiRequest(endpoint, { method: 'OPTIONS', signal: controller.signal })
      .then(async (metadata) => {
        const actionFields = metadata.actions?.[method]
          ?? (method === 'PATCH' ? metadata.actions?.PUT : null)
        if (!actionFields) {
          throw new Error('This account is not permitted to edit this record type.')
        }
        const editableFields = Object.entries(actionFields)
          .filter(([, field]) => !field.read_only)
          .map(([name, field]) => ({ name, ...field }))
        setFields(editableFields)
        setValues(Object.fromEntries(
          editableFields.map((field) => [field.name, initialValue(field, record)]),
        ))

        const related = editableFields.filter((field) => relationEndpoints[field.name])
        const lists = await Promise.all(related.map(async (field) => {
          const response = await apiRequest(
            `${relationEndpoints[field.name]}?page_size=100`,
            { signal: controller.signal },
          )
          return [field.name, response.results ?? response]
        }))
        setChoices(Object.fromEntries(lists))
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return
        setError(requestError.message || 'Could not load the editable fields.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [canWrite, endpoint, method, mode, record])

  const visibleFields = useMemo(
    () => fields.filter((field) => field.name !== 'status' || mode === 'create'),
    [fields, mode],
  )

  if (!canWrite) return null

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (mode === 'deactivate') {
        if (!reason.trim()) {
          setError('Enter a reason before deactivating this record.')
          return
        }
        await apiMutation(resourceUrl, 'DELETE', { reason: reason.trim() })
      } else if (mode === 'transition') {
        const payload = Object.fromEntries(
          transition.fields.map((field) => [field.name, values[field.name]]),
        )
        const missing = transition.fields.find(
          (field) => field.required && !String(payload[field.name] ?? '').trim(),
        )
        if (missing) {
          throw new Error(`${missing.label} is required.`)
        }
        await apiMutation(resourceUrl, 'POST', payload)
      } else {
        const payload = {}
        visibleFields.forEach((field) => {
          const raw = values[field.name]
          if (raw === '' && !field.required) {
            if (field.allow_null) payload[field.name] = null
            return
          }
          if (raw === '' && field.required) {
            payload[field.name] = raw
            return
          }
          if (field.type === 'boolean') {
            payload[field.name] = raw === 'true'
          } else if (['integer', 'decimal', 'float'].includes(field.type)) {
            payload[field.name] = Number(raw)
          } else if (relationEndpoints[field.name] && /^\d+$/.test(raw)) {
            payload[field.name] = Number(raw)
          } else if (field.type === 'object' || field.type === 'field') {
            try {
              payload[field.name] = raw.trim().startsWith('{') || raw.trim().startsWith('[')
                ? JSON.parse(raw)
                : raw
            } catch {
              throw new Error(`${field.label || field.name} must contain valid JSON.`)
            }
          } else {
            payload[field.name] = raw
          }
        })
        await apiMutation(resourceUrl, method, payload)
      }
      onSaved?.()
      onClose?.()
    } catch (requestError) {
      setError(requestError.message || 'The operation could not be completed.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      aria-labelledby="resource-editor-title"
      className="resource-editor"
      open
    >
      <form onSubmit={submit}>
        <header className="resource-editor-heading">
          <div>
            <p className="eyebrow">{title}</p>
            <h2 id="resource-editor-title">
              {mode === 'create'
                ? `Create ${title}`
                : mode === 'deactivate'
                  ? `${actionLabel || 'Deactivate'} ${title}`
                  : mode === 'transition'
                    ? `${transition.label} ${title}`
                    : `Edit ${title}`}
            </h2>
          </div>
          <button aria-label="Close dialog" onClick={onClose} type="button">×</button>
        </header>
        {error && <p className="resource-editor-error" role="alert">{error}</p>}
        {loading ? (
          <calcite-loader active label="Loading fields" />
        ) : mode === 'deactivate' ? (
          <>
            <p>{actionDescription || 'This action preserves the record and its history. Confirm only if active operations have been resolved.'}</p>
            <label>
              <span>Reason (required)</span>
              <textarea
                onChange={(event) => setReason(event.target.value)}
                required
                rows="3"
                value={reason}
              />
            </label>
          </>
        ) : mode === 'transition' ? (
          <div className="resource-editor-fields">
            {transition.fields.map((field) => (
              <label key={field.name}>
                <span>{field.label}{field.required ? ' *' : ''}</span>
                {field.type === 'textarea' ? (
                  <textarea
                    onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                    required={field.required}
                    rows="3"
                    value={values[field.name] ?? ''}
                  />
                ) : (
                  <input
                    onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                    required={field.required}
                    type={field.type || 'text'}
                    value={values[field.name] ?? ''}
                  />
                )}
              </label>
            ))}
          </div>
        ) : (
          <div className="resource-editor-fields">
            {visibleFields.map((field) => {
              const relationChoices = choices[field.name]
              const fieldChoices = field.choices
              const value = values[field.name] ?? ''
              return (
                <label key={field.name}>
                  <span>{field.label || field.name}{field.required ? ' *' : ''}</span>
                  {relationChoices || fieldChoices ? (
                    <select
                      onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      required={field.required}
                      value={value}
                    >
                      {!field.required && <option value="">Not set</option>}
                      {(relationChoices ?? fieldChoices).map((option) => (
                        <option
                          key={option.value ?? option.id}
                          value={option.value ?? option.id}
                        >
                          {option.display_name ?? option.label ?? relatedLabel(option)}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'boolean' ? (
                    <select
                      onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      value={value}
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : field.type === 'object' || field.type === 'field' ? (
                    <textarea
                      onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      required={field.required}
                      rows="3"
                      value={value}
                    />
                  ) : (
                    <input
                      onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      required={field.required}
                      step={field.type === 'decimal' || field.type === 'float' ? 'any' : undefined}
                      type={inputType(field)}
                      value={value}
                    />
                  )}
                  {field.help_text && <small>{field.help_text}</small>}
                </label>
              )
            })}
          </div>
        )}
        <footer className="resource-editor-actions">
          <button onClick={onClose} type="button">Cancel</button>
          <button disabled={saving || loading} type="submit">
            {saving ? 'Saving…' : mode === 'deactivate'
              ? `Confirm ${actionLabel || 'deactivation'}`
              : mode === 'transition'
                ? `Confirm ${transition.label}`
                : 'Save'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
