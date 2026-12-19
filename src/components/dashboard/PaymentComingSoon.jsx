import { useState } from 'react'
import {
  DollarSign,
  Clock,
  Shield,
  CheckCircle2,
  Receipt,
} from 'lucide-react'

export default function PaymentComingSoon({ role = 'user' }) {
  const [activeSubTab, setActiveSubTab] = useState(0)

  const getRoleConfig = () => {
    switch (role) {
      case 'organizer':
        return {
          title: 'Event Revenue & Payouts',
          subtitle: 'Track attendee fee collections, manage bank settlements, and handle refund requests.',
          tabs: [
            { id: 'revenue', label: 'Event Revenue' },
            { id: 'transactions', label: 'Transaction History' },
            { id: 'refunds', label: 'Refund Requests' },
            { id: 'payouts', label: 'Payout History' },
            { id: 'reports', label: 'Revenue Reports' },
          ],
          stats: [
            { label: 'Event Ticket Revenue', value: '₹0.00', sub: 'Gross ticket collections' },
            { label: 'Settled to Bank', value: '₹0.00', sub: 'Completed payouts' },
            { label: 'Refund Claims', value: '0', sub: 'Pending approval' },
          ],
          tabDetails: [
            {
              title: 'Event Ticket Revenue Overview',
              desc: 'Detailed breakdown of gross revenue, platform convenience fees, GST deductions, and net payable per event.',
              emptyText: 'No paid events hosted yet. You can set ticket fees when creating an event.',
            },
            {
              title: 'Attendee Transaction Ledger',
              desc: 'Immutable record of individual attendee ticket transactions, payment gateway IDs, and timestamps.',
              emptyText: 'No transactions recorded yet.',
            },
            {
              title: 'Attendee Refund Requests',
              desc: 'Review and approve cancellation refund requests submitted by registered attendees within your event refund window.',
              emptyText: 'No refund requests pending.',
            },
            {
              title: 'Bank & UPI Settlement History',
              desc: 'Automated T+2 business day settlement logs deposited directly to your verified bank account.',
              emptyText: 'No payouts have been initiated yet.',
            },
            {
              title: 'Financial & Tax Reports',
              desc: 'Download monthly event accounting statements, 18% GST invoices, and financial summaries in CSV and PDF.',
              emptyText: 'No tax statements generated yet.',
            },
          ],
          features: [
            'Configurable Ticket Fees in Indian Rupees (₹)',
            'Automated T+2 NEFT/RTGS/UPI Bank Settlements',
            'Configurable Event Refund Policy (100% before 48h, 50% before 24h)',
            'Instant Automated GST Invoicing for Organizers',
          ],
        }
      case 'admin':
        return {
          title: 'Platform Payment Gateway & Settlements',
          subtitle: 'Super Admin financial oversight, commission rates, cross-platform transactions, and organizer settlements.',
          tabs: [
            { id: 'platform_rev', label: 'Platform Revenue' },
            { id: 'all_tx', label: 'All Transactions' },
            { id: 'refund_mgmt', label: 'Refund Management' },
            { id: 'payout_mgmt', label: 'Organizer Payout Management' },
            { id: 'analytics', label: 'Payment Analytics' },
          ],
          stats: [
            { label: 'Platform Gross Volume', value: '₹0.00', sub: 'Total event bookings' },
            { label: 'Platform Revenue (1.5%)', value: '₹0.00', sub: 'Net commission retained' },
            { label: 'Escrow Reserve', value: '₹0.00', sub: 'Held in RBI-compliant escrow' },
          ],
          tabDetails: [
            {
              title: 'Platform Gross Revenue',
              desc: 'Real-time overview of ticket transaction volumes, take-rate commissions, and payment gateway processing fees.',
              emptyText: 'No paid registrations processed across the platform yet.',
            },
            {
              title: 'Universal Transaction Audit Trail',
              desc: 'Search, trace, and inspect any ticket payment by transaction ID, gateway reference, attendee email, or organizer.',
              emptyText: 'Transaction audit log is empty.',
            },
            {
              title: 'Global Dispute & Refund Moderation',
              desc: 'Arbitrate contested cancellations, failed payment reversals, and chargeback claims.',
              emptyText: 'No active payment disputes.',
            },
            {
              title: 'Organizer Payout Disbursement Queue',
              desc: 'Batch approval system for releasing escrow funds to event organizers following event completion.',
              emptyText: 'No organizer payouts in queue.',
            },
            {
              title: 'Financial Analytics & Yield Curves',
              desc: 'Visual metrics showing average ticket pricing, category revenue yields, and payment method distribution.',
              emptyText: 'Financial analytics will populate with transaction volume.',
            },
          ],
          features: [
            'Multi-Gateway Redundancy (Razorpay, Stripe, Cashfree)',
            'RBI-Compliant Node / Escrow Architecture',
            'Automated 1.5% Platform Commission Deduction',
            'Automated Chargeback & Reversal Handling',
          ],
        }
      default:
        return {
          title: 'My Payments & Billing',
          subtitle: 'Track your event pass receipts, payment statuses, and refund claims in one place.',
          tabs: [
            { id: 'my_payments', label: 'My Payments' },
            { id: 'history', label: 'Payment History' },
            { id: 'status', label: 'Transaction Status' },
            { id: 'receipts', label: 'Receipts & Tax Invoices' },
            { id: 'refund_status', label: 'Refund Status' },
          ],
          stats: [
            { label: 'Total Paid Passes', value: '0', sub: 'Currently all events are free' },
            { label: 'Total Amount Spent', value: '₹0.00', sub: 'Zero payment required' },
            { label: 'Refunds Credited', value: '₹0.00', sub: 'To original payment method' },
          ],
          tabDetails: [
            {
              title: 'Active Paid Event Passes',
              desc: 'Tickets with confirmed gateway payment receipts and entry validation QR codes.',
              emptyText: 'You currently have no paid event passes. All registered events are free.',
            },
            {
              title: 'Payment History & Ledger',
              desc: 'Chronological list of all your registration purchases with gateway timestamps and order IDs.',
              emptyText: 'No payment transactions recorded on your account.',
            },
            {
              title: 'Live Transaction Status',
              desc: 'Check real-time payment gateway verification status for pending or processing UPI/Card transactions.',
              emptyText: 'No pending payment verifications.',
            },
            {
              title: 'Official Invoices & Tax Receipts',
              desc: 'Download official GST-compliant tax invoices and event receipts for reimbursement or record-keeping.',
              emptyText: 'No receipts available to download.',
            },
            {
              title: 'Refund Status & Reversals',
              desc: 'Track the status of refunds for cancelled paid registrations back to your source account or UPI ID.',
              emptyText: 'No refund claims active.',
            },
          ],
          features: [
            'UPI (GPay, PhonePe, Paytm), Cards & NetBanking',
            'Instant Downloadable Tax Invoices & Entry Passes',
            '100% Free Event Support (No Payment Required)',
            'Secure 256-bit Encrypted Checkout Pipeline',
          ],
        }
    }
  }

  const config = getRoleConfig()
  const activeDetail = config.tabDetails[activeSubTab] || config.tabDetails[0]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* SaaS Feature Banner */}
      <div
        className="dash-card"
        style={{
          borderLeft: '4px solid var(--brand-gold)',
          background: 'linear-gradient(180deg, rgba(32,36,40,0.95), rgba(27,30,33,0.95))',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className="dash-badge dash-badge-gold">
                <Clock size={12} /> Coming Soon · Phase 2 Payment Gateway
              </span>
              <span className="dash-badge dash-badge-silver">
                <Shield size={12} /> Architecture & Data Models Prepared
              </span>
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: '4px 0 6px', color: 'var(--text-primary)' }}>
              {config.title}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              {config.subtitle}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--brand-silver)', background: 'rgba(0,0,0,0.3)', padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border-default)' }}>
              💡 All current events remain 100% free
            </span>
          </div>
        </div>
      </div>

      {/* Metric Stat Cards */}
      <div className="dash-grid-stats">
        {config.stats.map((stat, idx) => (
          <div key={idx} className="dash-card dash-stat-card">
            <div className="dash-stat-icon-wrap">
              <DollarSign size={20} />
            </div>
            <div className="dash-stat-details">
              <span className="dash-stat-label">{stat.label}</span>
              <span className="dash-stat-value">{stat.value}</span>
              <span className="dash-stat-sub">{stat.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Sub-tab Navigation */}
      <div className="dash-card">
        <div className="dash-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {config.tabs.map((tab, idx) => (
              <button
                key={tab.id}
                type="button"
                className={`dash-btn dash-btn-sm ${activeSubTab === idx ? 'dash-btn-primary' : 'dash-btn-secondary'}`}
                onClick={() => setActiveSubTab(idx)}
                style={{
                  fontWeight: activeSubTab === idx ? 700 : 500,
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Section Details */}
        <div
          style={{
            padding: 20,
            background: 'rgba(0,0,0,0.18)',
            borderRadius: 8,
            border: '1px solid var(--border-default)',
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
              {activeDetail.title}
            </h4>
            <span className="dash-badge dash-badge-silver">Phase 2 Spec</span>
          </div>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>
            {activeDetail.desc}
          </p>

          {/* Empty State Mock */}
          <div className="dash-empty-state" style={{ padding: '32px 16px' }}>
            <Receipt className="dash-empty-icon" />
            <h5 className="dash-empty-title" style={{ fontSize: 14 }}>{activeDetail.emptyText}</h5>
            <p className="dash-empty-desc" style={{ fontSize: 12 }}>
              Payment gateway integration (Razorpay / Cashfree) is ready to be connected upon backend migration approval.
            </p>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 12 }}>
          {config.features.map((feat, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: 12,
                background: 'rgba(255,255,255,0.02)',
                borderRadius: 8,
                border: '1px solid var(--border-default)',
                fontSize: 12.5,
                color: 'var(--text-secondary)',
              }}
            >
              <CheckCircle2 size={16} color="var(--brand-gold)" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
