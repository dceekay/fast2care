import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import fast2careLogo from '../assets/fast2care-logo.png'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { SITE_INFO } from '../data/siteInfo'
import { apiBridge } from '../services/apiBridge'
import {
  isExpiringSoon,
  PHARMACY_SYNCED_EVENT,
  pharmacyDb,
  type PharmacyMedicine,
  type PharmacySale,
} from '../services/pharmacyDb'
import type { PaymentMethod } from '../types/lims'

type PharmacyTab = 'pos' | 'inventory' | 'sales'
type StockFilter = 'all' | 'low' | 'expiring'
type IntakeMode = 'photo' | 'barcode' | 'manual'

type DetectedBarcode = { rawValue?: string }
type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>
}
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => NativeBarcodeDetector

function getBarcodeDetector(): NativeBarcodeDetector | null {
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
  if (!ctor) return null
  try {
    return new ctor({
      formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'],
    })
  } catch {
    try {
      return new ctor()
    } catch {
      return null
    }
  }
}

async function compressPackPhoto(file: File): Promise<{ dataUrl: string; detectedCode: string | null }> {
  const bitmap = await createImageBitmap(file)
  let detectedCode: string | null = null
  const detector = getBarcodeDetector()
  if (detector) {
    try {
      const hits = await detector.detect(bitmap)
      if (hits[0]?.rawValue) detectedCode = hits[0].rawValue.trim()
    } catch {
      // Ignore detector errors
    }
  }

  const maxSide = 240
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Canvas unavailable')
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.72), detectedCode }
}

const MED_CATEGORIES: readonly PharmacyMedicine['category'][] = [
  'Antimalarial',
  'Antibiotic',
  'Chronic Care',
  'Analgesic & GI',
  'Vitamins & Wellness',
  'Respiratory & Allergy',
] as const

export function PharmacyPage() {
  const { user, hasPermission } = useAuth()
  const isAdmin = hasPermission('users.manage')
  const canDispense = hasPermission('pharmacy.dispense')

  const [tab, setTab] = useState<PharmacyTab>('pos')
  const [medicines, setMedicines] = useState<PharmacyMedicine[]>([])
  const [sales, setSales] = useState<PharmacySale[]>([])
  const [pendingSync, setPendingSync] = useState(0)
  const [loading, setLoading] = useState(true)

  // POS Cart state
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<{ medicineId: string; qty: number }[]>([])
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [discountNgn, setDiscountNgn] = useState('0')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [receiptSale, setReceiptSale] = useState<PharmacySale | null>(null)

  // Inventory filter & 3-Way Add Product modal
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [showAddMed, setShowAddMed] = useState(false)
  const [intakeMode, setIntakeMode] = useState<IntakeMode>('manual')

  // Product form fields
  const [newName, setNewName] = useState('')
  const [newSku, setNewSku] = useState('')
  const [newBarcode, setNewBarcode] = useState('')
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState<string>('')
  const [newCat, setNewCat] = useState<PharmacyMedicine['category']>('Antimalarial')
  const [newUnit, setNewUnit] = useState('Pack')
  const [newBatch, setNewBatch] = useState('')
  const [newExpiry, setNewExpiry] = useState('2027-12-31')
  const [newNafdac, setNewNafdac] = useState('')
  const [newQty, setNewQty] = useState('20')
  const [newReorder, setNewReorder] = useState('8')
  const [newCost, setNewCost] = useState('1000')
  const [newPrice, setNewPrice] = useState('1500')
  const [newDiscountable, setNewDiscountable] = useState(true)

  // Barcode scanner state (Camera + USB Gun)
  const [scanInput, setScanInput] = useState('')
  const [scannedMatch, setScannedMatch] = useState<PharmacyMedicine | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraMsg, setCameraMsg] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimerRef = useRef<number | null>(null)

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3600)
  }, [])

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current)
      scanTimerRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    setCameraActive(false)
  }, [])

  const loadAll = useCallback(async () => {
    try {
      const [meds, saleList, outCount] = await Promise.all([
        pharmacyDb.listMedicines(),
        pharmacyDb.listSales(),
        pharmacyDb.getPendingOutboxCount(),
      ])
      setMedicines(meds)
      setSales(saleList)
      setPendingSync(outCount)
    } catch {
      showToast('err', 'Could not open local IndexedDB pharmacy store.')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const [meds, saleList, outCount] = await Promise.all([
          pharmacyDb.listMedicines(),
          pharmacyDb.listSales(),
          pharmacyDb.getPendingOutboxCount(),
        ])
        if (cancelled) return
        setMedicines(meds)
        setSales(saleList)
        setPendingSync(outCount)
      } catch {
        if (!cancelled) showToast('err', 'Could not open local IndexedDB pharmacy store.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void init()
    const onSynced = () => {
      void loadAll()
    }
    window.addEventListener(PHARMACY_SYNCED_EVENT, onSynced)
    return () => {
      cancelled = true
      window.removeEventListener(PHARMACY_SYNCED_EVENT, onSynced)
      stopCamera()
    }
  }, [showToast, stopCamera, loadAll])

  const lowStockCount = useMemo(
    () => medicines.filter((m) => m.stockQty <= m.reorderLevel).length,
    [medicines],
  )
  const expiringCount = useMemo(
    () => medicines.filter((m) => isExpiringSoon(m.expiryDate, 60)).length,
    [medicines],
  )

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase()
    return medicines.filter((m) => {
      if (tab === 'inventory') {
        if (stockFilter === 'low' && m.stockQty > m.reorderLevel) return false
        if (stockFilter === 'expiring' && !isExpiringSoon(m.expiryDate, 60)) return false
      }
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        (m.barcode ?? '').toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q)
      )
    })
  }, [medicines, search, tab, stockFilter])

  const cartDetails = useMemo(() => {
    return cart
      .map((line) => {
        const med = medicines.find((m) => m.id === line.medicineId)
        return med ? { med, qty: line.qty, lineTotal: med.sellingPriceNgn * line.qty } : null
      })
      .filter((x): x is { med: PharmacyMedicine; qty: number; lineTotal: number } => x !== null)
  }, [cart, medicines])

  const cartSubtotal = cartDetails.reduce((sum, item) => sum + item.lineTotal, 0)
  const cleanDiscount = Math.max(0, Math.min(cartSubtotal, Math.round(Number(discountNgn) || 0)))
  const cartNetTotal = Math.max(0, cartSubtotal - cleanDiscount)
  const totalSalesRevenue = sales.reduce((sum, s) => sum + s.netTotalNgn, 0)

  const addToCart = useCallback((med: PharmacyMedicine) => {
    if (med.stockQty <= 0) return
    setCart((prev) => {
      const existing = prev.find((l) => l.medicineId === med.id)
      if (existing) {
        if (existing.qty >= med.stockQty) return prev
        return prev.map((l) => (l.medicineId === med.id ? { ...l, qty: l.qty + 1 } : l))
      }
      return [...prev, { medicineId: med.id, qty: 1 }]
    })
  }, [])

  const updateCartQty = (medId: string, nextQty: number, maxStock: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((l) => l.medicineId !== medId))
      return
    }
    const clamped = Math.min(nextQty, maxStock)
    setCart((prev) => prev.map((l) => (l.medicineId === medId ? { ...l, qty: clamped } : l)))
  }

  const handlePosSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    const q = search.trim().toLowerCase()
    if (!q) return
    const exact = medicines.find(
      (m) => m.barcode?.toLowerCase() === q || m.sku.toLowerCase() === q,
    )
    if (exact && exact.stockQty > 0 && canDispense) {
      e.preventDefault()
      addToCart(exact)
      setSearch('')
      showToast('ok', `Scanned & added ${exact.name} to cart.`)
    }
  }

  const handleResolveBarcode = useCallback(
    (rawCode: string) => {
      const clean = rawCode.trim()
      if (!clean) return
      const match = medicines.find(
        (m) =>
          m.barcode?.toLowerCase() === clean.toLowerCase() ||
          m.sku.toLowerCase() === clean.toLowerCase(),
      )
      if (match) {
        setScannedMatch(match)
        setCameraMsg(`Matched existing product: ${match.name}`)
      } else {
        setScannedMatch(null)
        setNewBarcode(clean)
        if (!newSku.trim()) setNewSku(`RX-${clean.slice(-4)}`)
        setCameraMsg(`New barcode "${clean}" captured — fill in medicine name & price below.`)
        setIntakeMode('manual')
      }
    },
    [medicines, newSku],
  )

  const handleStartCameraScanner = async () => {
    setCameraMsg(null)
    setScannedMatch(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMsg('Camera API unavailable here. Use a USB barcode gun or type the code below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setCameraActive(true)
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      }, 60)

      const detector = getBarcodeDetector()
      if (!detector) {
        setCameraMsg(
          'Live camera is open, but this browser lacks native BarcodeDetector. Aim and snap a photo in the "Snap Photo" tab or use a USB scanner.',
        )
        return
      }
      setCameraMsg('Point the camera steadily at the medicine pack barcode…')
      scanTimerRef.current = window.setInterval(() => {
        const video = videoRef.current
        if (!video || video.readyState < 2) return
        void detector
          .detect(video)
          .then((hits) => {
            const code = hits[0]?.rawValue?.trim()
            if (code) {
              stopCamera()
              setScanInput(code)
              handleResolveBarcode(code)
            }
          })
          .catch(() => {})
      }, 450)
    } catch {
      setCameraMsg('Camera permission denied or no camera found. You can still use a USB scanner or Snap Photo.')
    }
  }

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const { dataUrl, detectedCode } = await compressPackPhoto(file)
      setNewPhotoDataUrl(dataUrl)
      if (detectedCode) {
        setNewBarcode(detectedCode)
        if (!newSku.trim()) setNewSku(`RX-${detectedCode.slice(-4)}`)
        showToast('ok', `Pack photo saved & barcode ${detectedCode} auto-detected!`)
      } else {
        showToast('ok', 'Pack photo captured and compressed for offline storage.')
      }
    } catch {
      showToast('err', 'Could not read that image. Please try another photo.')
    }
  }

  const openAddModal = (mode: IntakeMode = 'manual') => {
    stopCamera()
    setScannedMatch(null)
    setCameraMsg(null)
    setIntakeMode(mode)
    setShowAddMed(true)
  }

  const closeAddModal = () => {
    stopCamera()
    setShowAddMed(false)
  }

  const handleCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || cart.length === 0) return
    try {
      const sale = await pharmacyDb.commitSale({
        cart,
        discountNgn: cleanDiscount,
        paymentMethod,
        customerName,
        customerPhone,
        actor: user,
      })
      setCart([])
      setCustomerName('')
      setCustomerPhone('')
      setDiscountNgn('0')
      setReceiptSale(sale)
      await loadAll()
      if (navigator.onLine && apiBridge.getToken()) {
        void apiBridge.syncPharmacyToMySql().catch(() => {})
      }
      showToast(
        'ok',
        navigator.onLine
          ? `Sale ${sale.receiptNo} saved & auto-syncing to MySQL.`
          : `Sale ${sale.receiptNo} saved offline — will auto-sync once back online.`,
      )
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Checkout failed.')
    }
  }

  const handleRestock = async (med: PharmacyMedicine, addAmount = 10) => {
    try {
      await pharmacyDb.restockMedicine(med.id, addAmount, user)
      await loadAll()
      showToast('ok', `Added +${addAmount} ${med.unit} to ${med.name} (saved locally).`)
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not restock.')
    }
  }

  const handleAddMedicine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newName.trim()) return
    try {
      await pharmacyDb.upsertMedicine(
        {
          id: `med-${Date.now().toString(36)}`,
          sku: newSku.trim() || `RX-${Math.floor(100 + Math.random() * 899)}`,
          barcode: newBarcode.trim() || undefined,
          photoDataUrl: newPhotoDataUrl || undefined,
          name: newName.trim(),
          category: newCat,
          unit: newUnit.trim() || 'Pack',
          batchNumber: newBatch.trim() || 'BT-2612',
          expiryDate: newExpiry,
          nafdacNo: newNafdac.trim() || 'Verified',
          stockQty: Number(newQty) || 0,
          reorderLevel: Number(newReorder) || 10,
          costPriceNgn: Number(newCost) || 0,
          sellingPriceNgn: Number(newPrice) || 0,
          discountEligible: newDiscountable,
        },
        user,
      )
      closeAddModal()
      setNewName('')
      setNewSku('')
      setNewBarcode('')
      setNewPhotoDataUrl('')
      setNewBatch('')
      setNewNafdac('')
      await loadAll()
      showToast('ok', 'Medicine added to offline IndexedDB inventory.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add medicine.')
    }
  }

  const handleSyncToServer = async () => {
    try {
      const res = await apiBridge.syncPharmacyToMySql()
      await loadAll()
      showToast(
        'ok',
        `Synced ${res.syncedMedicines} medicine batch(es) and ${res.syncedSales} new sale(s) to MySQL!`,
      )
    } catch (err) {
      showToast(
        'err',
        err instanceof Error
          ? err.message
          : 'Backend offline — data remains safely stored in IndexedDB.',
      )
    }
  }

  const handleExportBackup = async () => {
    const json = await pharmacyDb.exportBackupJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fast2care-pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('ok', 'Offline pharmacy backup downloaded.')
  }

  return (
    <div className="portal-page">
      <div className="portal-page-header studio-header-row">
        <div>
          <p className="portal-kicker">OFFLINE-FIRST PHARMACY · INDEXEDDB ENGINE</p>
          <h1>Pharmacy POS &amp; Batch Inventory</h1>
          <p className="portal-sub">
            Pre-loaded with {medicines.length} essential Nigerian medicines. Add new products by
            snapping a photo, scanning a barcode, or typing manually — works 100% offline.
          </p>
        </div>

        <div className="studio-top-actions">
          <span className="mono-num portal-mode-pill">
            IndexedDB · {pendingSync} queued for sync
          </span>
          <button type="button" className="btn-portal-ghost accent" onClick={handleSyncToServer}>
            Sync to MySQL
          </button>
          <button type="button" className="btn-portal-ghost" onClick={handleExportBackup}>
            Export Backup
          </button>
          {canDispense && (
            <>
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => openAddModal('barcode')}
              >
                <Icon name="qr" />
                <span>Scan Barcode</span>
              </button>
              <button
                type="button"
                className="btn-login-submit inline"
                onClick={() => openAddModal('photo')}
              >
                <Icon name="plus" />
                <span>Add Product</span>
              </button>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className={toast.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'} role="status">
          <Icon name={toast.type === 'ok' ? 'check' : 'shieldCheck'} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Compact Pharmacy KPI Bar */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card">
          <span>Active Medicines</span>
          <strong className="mono-num">{medicines.length}</strong>
          <small>Nigerian essentials seeded offline</small>
        </div>
        <div className="dash-kpi-card">
          <span>Low Stock Alerts</span>
          <strong className="mono-num">{lowStockCount}</strong>
          <small>At or below reorder level</small>
        </div>
        <div className="dash-kpi-card">
          <span>Expiring Soon (≤ 60d)</span>
          <strong className="mono-num">{expiringCount}</strong>
          <small>Batch expiry radar active</small>
        </div>
        <div className="dash-kpi-card">
          <span>Pharmacy Sales</span>
          <strong className="mono-num">{formatNaira(totalSalesRevenue)}</strong>
          <small>{sales.length} receipt(s) recorded</small>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="studio-cat-pills" style={{ marginBottom: 18 }}>
        <button
          type="button"
          className={tab === 'pos' ? 'studio-cat-pill active' : 'studio-cat-pill'}
          onClick={() => setTab('pos')}
        >
          POS &amp; Dispense
        </button>
        <button
          type="button"
          className={tab === 'inventory' ? 'studio-cat-pill active' : 'studio-cat-pill'}
          onClick={() => setTab('inventory')}
        >
          Inventory &amp; Batches ({medicines.length})
        </button>
        <button
          type="button"
          className={tab === 'sales' ? 'studio-cat-pill active' : 'studio-cat-pill'}
          onClick={() => setTab('sales')}
        >
          Sales History ({sales.length})
        </button>
      </div>

      {loading ? (
        <div className="portal-card">Loading local IndexedDB pharmacy ledger…</div>
      ) : tab === 'pos' ? (
        <div className="reception-grid">
          {/* Left: Fast Medicine Picker */}
          <div className="portal-card">
            <div className="studio-header-row" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Select Medicines</h2>
              {canDispense && (
                <button
                  type="button"
                  className="btn-portal-ghost accent"
                  onClick={() => openAddModal('barcode')}
                >
                  <Icon name="qr" />
                  <span>Scan</span>
                </button>
              )}
            </div>

            <div className="studio-search-box" style={{ marginBottom: 12 }}>
              <Icon name="search" />
              <input
                type="search"
                placeholder="Search medicine or scan barcode & press Enter (e.g. Lonart, 6154000010018)…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handlePosSearchKeyDown}
              />
            </div>

            <div className="rx-pos-list">
              {filteredMeds.map((med) => {
                const inCart = cart.find((l) => l.medicineId === med.id)?.qty ?? 0
                const isLow = med.stockQty <= med.reorderLevel
                return (
                  <button
                    key={med.id}
                    type="button"
                    disabled={med.stockQty <= 0 || !canDispense}
                    className={inCart > 0 ? 'pick-test-row active' : 'pick-test-row'}
                    onClick={() => addToCart(med)}
                  >
                    <div className="rx-med-lead">
                      {med.photoDataUrl && (
                        <img
                          src={med.photoDataUrl}
                          alt={med.name}
                          className="rx-pack-thumb"
                          width={38}
                          height={38}
                        />
                      )}
                      <div>
                        <strong>{med.name}</strong>
                        <span className="mono-num">
                          {med.sku}
                          {med.barcode ? ` · ${med.barcode}` : ''} · {med.unit} · Stock:{' '}
                          <b style={{ color: isLow ? '#b91c1c' : 'inherit' }}>{med.stockQty}</b>
                        </span>
                      </div>
                    </div>
                    <div className="rx-pos-right">
                      <span className="mono-num pick-price">
                        {formatNaira(med.sellingPriceNgn)}
                      </span>
                      {inCart > 0 && <span className="mono-num rx-cart-pill">×{inCart}</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right: Checkout Cart */}
          <form className="portal-card" onSubmit={handleCheckout}>
            <h2>Dispensing Cart ({cartDetails.length})</h2>

            {cartDetails.length === 0 ? (
              <p className="portal-sub" style={{ marginBottom: 18 }}>
                Tap any medicine on the left (or scan its barcode) to add it to this customer&apos;s
                receipt. Works even if internet is disconnected.
              </p>
            ) : (
              <div className="rx-cart-items">
                {cartDetails.map(({ med, qty, lineTotal }) => (
                  <div key={med.id} className="rx-cart-row">
                    <div>
                      <strong>{med.name}</strong>
                      <span className="mono-num">
                        {formatNaira(med.sellingPriceNgn)} × {qty} = {formatNaira(lineTotal)}
                      </span>
                    </div>
                    <div className="rx-qty-stepper">
                      <button
                        type="button"
                        onClick={() => updateCartQty(med.id, qty - 1, med.stockQty)}
                        aria-label={`Decrease ${med.name}`}
                      >
                        −
                      </button>
                      <span className="mono-num">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(med.id, qty + 1, med.stockQty)}
                        aria-label={`Increase ${med.name}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="reception-fields-grid">
              <div className="form-field">
                <label htmlFor="rx-cust">Customer Name (Optional)</label>
                <input
                  id="rx-cust"
                  type="text"
                  placeholder="Walk-In Customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="rx-phone">Phone (Optional)</label>
                <input
                  id="rx-phone"
                  type="tel"
                  placeholder="080..."
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="rx-pay">Payment Method</label>
                <select
                  id="rx-pay"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  <option value="cash">Cash</option>
                  <option value="transfer">Bank Transfer</option>
                  <option value="card">POS Card</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="rx-disc">Customer Discount (₦)</label>
                <input
                  id="rx-disc"
                  type="number"
                  min={0}
                  step={50}
                  value={discountNgn}
                  onChange={(e) => setDiscountNgn(e.target.value)}
                />
              </div>
            </div>

            <div className="reception-total-bar">
              <div>
                <span>Net Payable</span>
                <strong className="mono-num">{formatNaira(cartNetTotal)}</strong>
              </div>
              <button
                type="submit"
                className="btn-login-submit inline"
                disabled={cartDetails.length === 0 || !canDispense}
              >
                <Icon name="check" />
                <span>Complete Sale &amp; Receipt</span>
              </button>
            </div>
          </form>
        </div>
      ) : tab === 'inventory' ? (
        <div className="portal-card">
          <div className="studio-header-row" style={{ marginBottom: 14 }}>
            <div className="studio-cat-pills">
              <button
                type="button"
                className={stockFilter === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setStockFilter('all')}
              >
                All ({medicines.length})
              </button>
              <button
                type="button"
                className={stockFilter === 'low' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setStockFilter('low')}
              >
                Low Stock ({lowStockCount})
              </button>
              <button
                type="button"
                className={stockFilter === 'expiring' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setStockFilter('expiring')}
              >
                Expiring ≤ 60d ({expiringCount})
              </button>
            </div>
            <div className="studio-search-box" style={{ minWidth: 240 }}>
              <Icon name="search" />
              <input
                type="search"
                placeholder="Filter inventory…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="queue-list">
            {filteredMeds.map((med) => {
              const low = med.stockQty <= med.reorderLevel
              const exp = isExpiringSoon(med.expiryDate, 60)
              return (
                <div key={med.id} className="queue-row">
                  <div className="rx-med-lead">
                    {med.photoDataUrl && (
                      <img
                        src={med.photoDataUrl}
                        alt={med.name}
                        className="rx-pack-thumb"
                        width={44}
                        height={44}
                      />
                    )}
                    <div>
                      <div className="queue-top-tags">
                        <span className="mono-num studio-code">{med.sku}</span>
                        {med.barcode && <span className="mono-num studio-dept">{med.barcode}</span>}
                        <span className="studio-dept">{med.category}</span>
                        {low && <span className="flag-pill flag-high">Low Stock</span>}
                        {exp && (
                          <span className="flag-pill flag-low">Expiring {med.expiryDate}</span>
                        )}
                      </div>
                      <strong>{med.name}</strong>
                      <span className="queue-sub mono-num">
                        Stock: {med.stockQty} {med.unit} · Batch {med.batchNumber} · Exp{' '}
                        {med.expiryDate} · NAFDAC {med.nafdacNo} ·{' '}
                        <strong>{formatNaira(med.sellingPriceNgn)}</strong>
                      </span>
                    </div>
                  </div>
                  {canDispense && (
                    <div className="studio-card-actions">
                      <button
                        type="button"
                        className="btn-portal-ghost accent"
                        onClick={() => handleRestock(med, 10)}
                      >
                        +10 Restock
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="portal-card">
          <h2>Dispensing Receipts ({sales.length})</h2>
          {sales.length === 0 ? (
            <p className="portal-sub">
              No pharmacy sales recorded yet. Ring up a sale in POS &amp; Dispense.
            </p>
          ) : (
            <div className="queue-list">
              {sales.map((sale) => (
                <div key={sale.id} className="queue-row">
                  <div>
                    <div className="queue-top-tags">
                      <span className="mono-num studio-code">{sale.receiptNo}</span>
                      <span className="req-status-pill st-completed">
                        {sale.syncStatus === 'synced' ? 'Synced' : 'Saved Offline'}
                      </span>
                    </div>
                    <strong>
                      {sale.customerName} — {sale.items.length} item(s) ·{' '}
                      <span className="mono-num">{formatNaira(sale.netTotalNgn)}</span>
                    </strong>
                    <span className="queue-sub">
                      {new Date(sale.createdAt).toLocaleString('en-NG')} ·{' '}
                      {sale.paymentMethod.toUpperCase()} · By {sale.dispensedBy}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-portal-ghost"
                    onClick={() => setReceiptSale(sale)}
                  >
                    Print Receipt
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3-Way Add Product Modal (Snap Photo | Barcode Scanner | Manual Entry) */}
      {showAddMed && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add Medicine Product"
        >
          <div className="studio-modal">
            <div className="studio-modal-head">
              <div>
                <span className="portal-kicker">3-WAY PRODUCT INTAKE · OFFLINE-READY</span>
                <h2>Add or Scan Pharmacy Product</h2>
              </div>
              <button type="button" className="btn-portal-ghost" onClick={closeAddModal}>
                Close
              </button>
            </div>

            <div className="studio-modal-body">
              {/* Intake Mode Switcher */}
              <div className="studio-cat-pills" style={{ marginBottom: 16 }}>
                <button
                  type="button"
                  className={intakeMode === 'photo' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => {
                    stopCamera()
                    setIntakeMode('photo')
                  }}
                >
                  1. Snap Pack Photo
                </button>
                <button
                  type="button"
                  className={intakeMode === 'barcode' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setIntakeMode('barcode')}
                >
                  2. Barcode Scanner
                </button>
                <button
                  type="button"
                  className={intakeMode === 'manual' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => {
                    stopCamera()
                    setIntakeMode('manual')
                  }}
                >
                  3. Manual Entry
                </button>
              </div>

              {/* Mode 1: Snap Photo */}
              {intakeMode === 'photo' && (
                <div className="intake-panel">
                  <p className="portal-sub">
                    Snap a clear photo of the medicine pack using your phone or webcam. Fast2Care
                    compresses it for fast offline IndexedDB storage and automatically checks for
                    barcodes in the shot.
                  </p>
                  <div className="intake-photo-box">
                    {newPhotoDataUrl ? (
                      <img
                        src={newPhotoDataUrl}
                        alt="Captured medicine pack"
                        className="intake-photo-preview"
                      />
                    ) : (
                      <div className="intake-photo-placeholder">No pack photo captured yet</div>
                    )}
                    <div className="intake-photo-actions">
                      <label className="btn-login-submit inline" style={{ cursor: 'pointer' }}>
                        <span>Take / Choose Pack Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoSelected}
                          style={{ display: 'none' }}
                        />
                      </label>
                      {newPhotoDataUrl && (
                        <button
                          type="button"
                          className="btn-portal-ghost"
                          onClick={() => setNewPhotoDataUrl('')}
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Mode 2: Barcode Scanner (Camera + USB Gun) */}
              {intakeMode === 'barcode' && (
                <div className="intake-panel">
                  <p className="portal-sub">
                    Scan with your phone/laptop camera OR plug in a USB/Bluetooth barcode scanner
                    gun into the field below. Existing items can be added to POS or restocked
                    instantly; new barcodes prefill the product form.
                  </p>

                  <div className="intake-scan-row">
                    <input
                      type="text"
                      placeholder="Focus here for USB scanner gun or type EAN-13 barcode…"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleResolveBarcode(scanInput)
                        }
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn-portal-ghost accent"
                      onClick={() => handleResolveBarcode(scanInput)}
                    >
                      Lookup
                    </button>
                    {!cameraActive ? (
                      <button
                        type="button"
                        className="btn-login-submit inline"
                        onClick={handleStartCameraScanner}
                      >
                        Start Camera
                      </button>
                    ) : (
                      <button type="button" className="btn-portal-ghost" onClick={stopCamera}>
                        Stop Camera
                      </button>
                    )}
                  </div>

                  {cameraActive && (
                    <div className="camera-preview-wrap">
                      <video ref={videoRef} playsInline muted className="camera-preview-video" />
                      <div className="camera-scan-reticle" aria-hidden="true" />
                    </div>
                  )}

                  {cameraMsg && (
                    <div className="portal-alert ok" style={{ marginTop: 12 }}>
                      <Icon name="qr" />
                      <span>{cameraMsg}</span>
                    </div>
                  )}

                  {scannedMatch && (
                    <div className="scanned-match-card">
                      <div>
                        <strong>{scannedMatch.name}</strong>
                        <span className="mono-num">
                          {scannedMatch.sku} · {scannedMatch.barcode} · Stock:{' '}
                          {scannedMatch.stockQty} · {formatNaira(scannedMatch.sellingPriceNgn)}
                        </span>
                      </div>
                      <div className="studio-card-actions">
                        <button
                          type="button"
                          className="btn-login-submit inline"
                          onClick={() => {
                            addToCart(scannedMatch)
                            closeAddModal()
                            setTab('pos')
                            showToast('ok', `Added ${scannedMatch.name} to POS cart.`)
                          }}
                        >
                          Add to POS Cart
                        </button>
                        <button
                          type="button"
                          className="btn-portal-ghost accent"
                          onClick={async () => {
                            await handleRestock(scannedMatch, 10)
                            closeAddModal()
                          }}
                        >
                          +10 Restock
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Shared Product Details Form (visible in Photo & Manual tabs) */}
              {intakeMode !== 'barcode' && (
                <form onSubmit={handleAddMedicine}>
                  <div className="studio-meta-grid">
                    <div className="form-field">
                      <label htmlFor="med-name">Medicine Name</label>
                      <input
                        id="med-name"
                        type="text"
                        placeholder="e.g. Lonart DS 80/480mg"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-barcode">Barcode (EAN-13 / QR)</label>
                      <input
                        id="med-barcode"
                        type="text"
                        placeholder="e.g. 6154000010999"
                        value={newBarcode}
                        onChange={(e) => setNewBarcode(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-sku">Internal SKU</label>
                      <input
                        id="med-sku"
                        type="text"
                        placeholder="RX-037"
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-cat">Category</label>
                      <select
                        id="med-cat"
                        value={newCat}
                        onChange={(e) =>
                          setNewCat(e.target.value as PharmacyMedicine['category'])
                        }
                      >
                        {MED_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-unit">Unit</label>
                      <input
                        id="med-unit"
                        type="text"
                        value={newUnit}
                        onChange={(e) => setNewUnit(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-batch">Batch Number</label>
                      <input
                        id="med-batch"
                        type="text"
                        value={newBatch}
                        onChange={(e) => setNewBatch(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-exp">Expiry Date</label>
                      <input
                        id="med-exp"
                        type="date"
                        value={newExpiry}
                        onChange={(e) => setNewExpiry(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-nafdac">NAFDAC No.</label>
                      <input
                        id="med-nafdac"
                        type="text"
                        value={newNafdac}
                        onChange={(e) => setNewNafdac(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-qty">Opening Stock Qty</label>
                      <input
                        id="med-qty"
                        type="number"
                        min={0}
                        value={newQty}
                        onChange={(e) => setNewQty(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-reorder">Low-Stock Alert At</label>
                      <input
                        id="med-reorder"
                        type="number"
                        min={0}
                        value={newReorder}
                        onChange={(e) => setNewReorder(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-cost">Cost Price (₦)</label>
                      <input
                        id="med-cost"
                        type="number"
                        min={0}
                        value={newCost}
                        onChange={(e) => setNewCost(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-price">
                        Selling Price (₦) {!isAdmin && '— Admin Controls Existing'}
                      </label>
                      <input
                        id="med-price"
                        type="number"
                        min={0}
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                      />
                    </div>
                  </div>
                  <label className="remember-row">
                    <input
                      type="checkbox"
                      checked={newDiscountable}
                      onChange={(e) => setNewDiscountable(e.target.checked)}
                    />
                    <span>Eligible for Fast2Care special customer discounts</span>
                  </label>
                  <div className="studio-modal-foot">
                    <button type="button" className="btn-portal-ghost" onClick={closeAddModal}>
                      Cancel
                    </button>
                    <button type="submit" className="btn-login-submit inline">
                      Save Product Offline
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Pharmacy Receipt Modal */}
      {receiptSale && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Pharmacy Receipt"
        >
          <div className="studio-modal print-doc-modal">
            <div className="studio-modal-head no-print">
              <div>
                <span className="portal-kicker">PHARMACY RECEIPT</span>
                <h2>{receiptSale.receiptNo}</h2>
              </div>
              <div className="studio-top-actions">
                <button
                  type="button"
                  className="btn-login-submit inline"
                  onClick={() => window.print()}
                >
                  Print Receipt
                </button>
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setReceiptSale(null)}
                >
                  Close
                </button>
              </div>
            </div>
            <div className="printable-sheet receipt-compact">
              <div className="print-letterhead">
                <div className="print-brand-left">
                  <img src={fast2careLogo} alt="Fast2Care logo" width={48} height={38} />
                  <div>
                    <h1>FAST2CARE PHARMACY &amp; STORE</h1>
                    <p>
                      {SITE_INFO.streetArea}, {SITE_INFO.landmarks}, {SITE_INFO.cityCountry}
                    </p>
                    <p className="mono-num">
                      Tel: {SITE_INFO.primaryPhoneDisplay}, {SITE_INFO.secondaryPhoneDisplay}
                    </p>
                  </div>
                </div>
              </div>
              <div className="print-patient-bar">
                <div>
                  <span>Receipt No</span>
                  <strong className="mono-num">{receiptSale.receiptNo}</strong>
                </div>
                <div>
                  <span>Customer</span>
                  <strong>{receiptSale.customerName}</strong>
                </div>
                <div>
                  <span>Cashier</span>
                  <strong>{receiptSale.dispensedBy}</strong>
                </div>
                <div>
                  <span>Date &amp; Time</span>
                  <strong className="mono-num">
                    {new Date(receiptSale.createdAt).toLocaleString('en-NG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </strong>
                </div>
              </div>
              <table className="print-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptSale.items.map((item) => (
                    <tr key={item.medicineId}>
                      <td>
                        <strong>{item.name}</strong> ({item.unit})
                      </td>
                      <td className="mono-num">{item.qty}</td>
                      <td className="mono-num">{formatNaira(item.unitPriceNgn)}</td>
                      <td className="mono-num">{formatNaira(item.lineTotalNgn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="print-totals-box">
                <div>
                  <span>Subtotal:</span>
                  <strong className="mono-num">{formatNaira(receiptSale.subtotalNgn)}</strong>
                </div>
                {receiptSale.discountNgn > 0 && (
                  <div className="discount-row">
                    <span>Customer Discount:</span>
                    <strong className="mono-num">−{formatNaira(receiptSale.discountNgn)}</strong>
                  </div>
                )}
                <div className="grand-total">
                  <span>Total Paid ({receiptSale.paymentMethod.toUpperCase()}):</span>
                  <strong className="mono-num">{formatNaira(receiptSale.netTotalNgn)}</strong>
                </div>
              </div>

              <div className="receipt-footer-stamp-row">
                <div className="receipt-cashier-sign">
                  <span>Served by Cashier</span>
                  <strong>{receiptSale.dispensedBy}</strong>
                  <small>Fast2Care Pharmacy · Rijiyar Zaki, Kano</small>
                </div>

                <div className="receipt-official-stamp" aria-label="Official Fast2Care Paid Stamp">
                  <span className="stamp-top">FAST2CARE · KANO</span>
                  <strong className="stamp-mid">PAID &amp; DISPENSED</strong>
                  <span className="stamp-bot mono-num">
                    {new Date(receiptSale.createdAt).toLocaleDateString('en-NG')}
                  </span>
                </div>
              </div>

              <p className="receipt-thank-you">
                Thank you for choosing Fast2Care — please come again!
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
