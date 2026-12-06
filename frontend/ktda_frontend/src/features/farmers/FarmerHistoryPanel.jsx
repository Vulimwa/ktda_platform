import { farmerRequestMessage, formatFarmerDate, formatFarmerNumber } from './farmerFormat.jsx'

function FarmerHistoryPanel({
  kind,
  state,
  loading,
  page,
  onPageChange,
  onRetry,
}) {
  const payments = kind === 'payments'
  const data = state.data
  const rows = data?.results ?? []
  const pageCount = Math.max(1, Math.ceil((data?.count ?? 0) / 100))

  return (
    <section className="farmer-history-panel" aria-label={payments ? 'Payment history' : 'Delivery history'}>
      {state.error && (
        <calcite-alert open kind="danger" icon>
          <span>{farmerRequestMessage(state.error)}</span>
          <calcite-button slot="actions-end" appearance="transparent" scale="s" onClick={onRetry}>
            Retry
          </calcite-button>
        </calcite-alert>
      )}

      {loading ? (
        <div className="farmer-loading-state">
          <calcite-loader active label={`Loading ${payments ? 'payments' : 'deliveries'}`} />
        </div>
      ) : state.error ? null : rows.length === 0 ? (
        <div className="farmer-empty-state">
          <p>No {payments ? 'payments' : 'delivery records'} are available for this period.</p>
        </div>
      ) : (
        <>
          <div className="farmer-table-scroll">
            <table className="farmer-table farmer-history-table">
              {payments ? (
                <>
                  <thead>
                    <tr>
                      <th scope="col">Accrual date</th>
                      <th scope="col">Payment date</th>
                      <th scope="col">Amount due</th>
                      <th scope="col">Amount paid</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((payment) => (
                      <tr key={payment.id}>
                        <td>{formatFarmerDate(payment.accrual_date)}</td>
                        <td>{formatFarmerDate(payment.payment_date)}</td>
                        <td>{formatMoney(payment.amount_due, payment.currency)}</td>
                        <td>{formatMoney(payment.amount_paid, payment.currency)}</td>
                        <td><span className={`farmer-status farmer-status-${payment.status}`}>{payment.status || 'Unavailable'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead>
                    <tr>
                      <th scope="col">Collection date</th>
                      <th scope="col">Buying centre at collection</th>
                      <th scope="col">Factory at collection</th>
                      <th scope="col">Green leaf</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((delivery) => (
                      <tr key={delivery.id}>
                        <td>{formatFarmerDate(delivery.collection_date)}</td>
                        <td>{delivery.buying_centre_name || 'Unavailable'}</td>
                        <td>{delivery.factory_name || 'Unavailable'}</td>
                        <td>{formatFarmerNumber(delivery.green_leaf_kg, 3)} kg</td>
                        <td><span className={`farmer-status farmer-status-${delivery.status}`}>{delivery.status || 'Unavailable'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
            </table>
          </div>

          <footer className="farmer-pagination">
            <span>{(data?.count ?? 0).toLocaleString('en-KE')} records</span>
            <div>
              <calcite-button
                appearance="outline"
                scale="s"
                disabled={!data?.previous || loading}
                onClick={() => onPageChange(page - 1)}
              >
                Previous
              </calcite-button>
              <span>Page {page} of {pageCount}</span>
              <calcite-button
                appearance="outline"
                scale="s"
                disabled={!data?.next || loading}
                onClick={() => onPageChange(page + 1)}
              >
                Next
              </calcite-button>
            </div>
          </footer>
        </>
      )}
    </section>
  )
}

function formatMoney(value, currency) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  const amount = formatFarmerNumber(value, 2)
  return amount === 'Unavailable' ? amount : `${currency || ''} ${amount}`.trim()
}

export default FarmerHistoryPanel
