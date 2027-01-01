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
import {
  AlertTriangle,
  Banknote,
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  LayoutDashboard,
  Package,
  Plus,
  Printer,
  Receipt,
  ScanBarcode,
  Search,
  ShoppingCart,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react'
import fast2careLogo from '../assets/fast2care-logo.png'
import {
  SweetConfirmModal,
  type SweetConfirmConfig,
} from '../components/portal/SweetConfirmModal'
import { useAuth } from '../context/useAuth'
import { formatNaira } from '../data/labTests'
import { SITE_INFO } from '../data/siteInfo'
import { apiBridge } from '../services/apiBridge'
import { consumeDailyPharmacyWelcome, getCurrentPharmacyShift } from '../services/pharmacyShift'
import {
  getNotificationSupport,
  requestNotificationPermission,
  sendAppNotification,
  type NotificationSupportState,
} from '../services/notifications'
import {
  isExpiringSoon,
  PHARMACY_SYNCED_EVENT,
  pharmacyDb,
  type PharmacyMedicine,
  type PharmacySale,
  type PharmacyStockIntake,
} from '../services/pharmacyDb'
import type { PaymentMethod } from '../types/lims'

type PharmacyTab = 'dashboard' | 'pos' | 'inventory' | 'sales'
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

async function compressPackPhoto(
  file: File,
): Promise<{ dataUrl: string; detectedCode: string | null }> {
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
  'Supplements & Vitamins',
  'Respiratory & Allergy',
  'Topical & Eye/Ear',
] as const

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  transfer: 'Bank Transfer',
  card: 'POS Card',
}

const WELCOME_NOTES = [
  'Every thoughtful detail you handle helps someone feel cared for.',
  'Your patience and kindness make a real difference today.',
  'Small acts of care can make someone’s whole day better.',
  'You bring skill, calm, and care to every person you help.',
  'A great day starts with the good you do for others.',
]

function getTimeGreeting(date: Date) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function PharmacyPage() {
  const { user, hasPermission } = useAuth()
  const isAdmin = hasPermission('users.manage')
  const canDispense = hasPermission('pharmacy.dispense')

  const [tab, setTab] = useState<PharmacyTab>('dashboard')
  const [medicines, setMedicines] = useState<PharmacyMedicine[]>([])
  const [sales, setSales] = useState<PharmacySale[]>([])
  const [stockIntakes, setStockIntakes] = useState<PharmacyStockIntake[]>([])
  const [pendingSync, setPendingSync] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [notifState, setNotifState] = useState<NotificationSupportState>(() =>
    getNotificationSupport(),
  )
  const [nowMs] = useState(() => Date.now())
  const [showWelcome, setShowWelcome] = useState(() => consumeDailyPharmacyWelcome(user?.id))
  const [loginAt] = useState(() => {
    const shift = getCurrentPharmacyShift(user?.id)
    const parsed = shift ? new Date(shift.startedAt) : new Date()
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed
  })
  const [welcomeNote] = useState(() => WELCOME_NOTES[Math.floor(Math.random() * WELCOME_NOTES.length)])

  // Sweet-Alert confirmation state
  const [confirmConfig, setConfirmConfig] = useState<SweetConfirmConfig | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  // POS Cart state
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<'all' | PharmacyMedicine['category']>(
    'all',
  )
  const [cart, setCart] = useState<{ medicineId: string; qty: number }[]>([])
  const [showExtras, setShowExtras] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [discountNgn, setDiscountNgn] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [receiptSale, setReceiptSale] = useState<PharmacySale | null>(null)

  // Inventory filter, Stock History view & 3-Way Add Product modal
  const [inventoryView, setInventoryView] = useState<'shelves' | 'history'>('shelves')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [showAddMed, setShowAddMed] = useState(false)
  const [intakeMode, setIntakeMode] = useState<IntakeMode>('photo')

  // Receive Stock (GRN Protocol) Modal state
  const [restockMed, setRestockMed] = useState<PharmacyMedicine | null>(null)
  const [restockUnits, setRestockUnits] = useState('20')
  const [restockDate, setRestockDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [restockBatch, setRestockBatch] = useState('')
  const [restockExpiry, setRestockExpiry] = useState('')
  const [restockSupplier, setRestockSupplier] = useState('')
  const [restockInvoice, setRestockInvoice] = useState('')
  const [restockCost, setRestockCost] = useState('')
  const [restockPrice, setRestockPrice] = useState('')
  const [restockNotes, setRestockNotes] = useState('')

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
  const [newDateAdded, setNewDateAdded] = useState(() => new Date().toISOString().slice(0, 10))
  const [newSupplier, setNewSupplier] = useState('')
  const [newInvoice, setNewInvoice] = useState('')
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
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000)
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
      const [meds, saleList, intakeList, outCount] = await Promise.all([
        pharmacyDb.listMedicines(),
        pharmacyDb.listSales(),
        pharmacyDb.listStockIntakes(),
        pharmacyDb.getPendingOutboxCount(),
      ])
      setMedicines(meds)
      setSales(saleList)
      setStockIntakes(intakeList)
      setPendingSync(outCount)
    } catch {
      showToast('err', 'Could not open local storage for Pharmacy.')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const [meds, saleList, intakeList, outCount] = await Promise.all([
          pharmacyDb.listMedicines(),
          pharmacyDb.listSales(),
          pharmacyDb.listStockIntakes(),
          pharmacyDb.getPendingOutboxCount(),
        ])
        if (cancelled) return
        setMedicines(meds)
        setSales(saleList)
        setStockIntakes(intakeList)
        setPendingSync(outCount)
      } catch {
        if (!cancelled) showToast('err', 'Could not open local storage for Pharmacy.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void init()
    const onSynced = () => void loadAll()
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener(PHARMACY_SYNCED_EVENT, onSynced)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      cancelled = true
      window.removeEventListener(PHARMACY_SYNCED_EVENT, onSynced)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      stopCamera()
    }
  }, [showToast, stopCamera, loadAll])

  const stats = useMemo(() => {
    const todayStr = new Date(nowMs).toISOString().slice(0, 10)
    const todaySales = sales.filter((sale) => sale.createdAt.slice(0, 10) === todayStr)

    return {
      todayRevenue: todaySales.reduce((sum, sale) => sum + sale.netTotalNgn, 0),
      todayCount: todaySales.length,
      lowStockCount: medicines.filter((medicine) => medicine.stockQty <= medicine.reorderLevel)
        .length,
      expiringCount: medicines.filter((medicine) => isExpiringSoon(medicine.expiryDate, 60)).length,
    }
  }, [medicines, sales, nowMs])

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase()
    return medicines.filter((m) => {
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false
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
  }, [medicines, search, selectedCategory, tab, stockFilter])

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
      showToast('ok', `Added ${exact.name} to cart.`)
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
        setCameraMsg(`Found medicine: ${match.name}`)
      } else if (isAdmin) {
        setScannedMatch(null)
        setNewBarcode(clean)
        if (!newSku.trim()) setNewSku(`RX-${clean.slice(-4)}`)
        setCameraMsg(`New barcode "${clean}" scanned — enter name & price below.`)
        setIntakeMode('manual')
      } else {
        setScannedMatch(null)
        setCameraMsg(`Barcode "${clean}" is not in stock yet. Only Admin can add new stock.`)
      }
    },
    [medicines, newSku, isAdmin],
  )

  const handleStartCameraScanner = async () => {
    setCameraMsg(null)
    setScannedMatch(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMsg('Camera not available here. You can plug in a USB scanner or type the code.')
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
          'Camera is open. If your browser does not auto-read barcodes, use "Snap Photo" or a USB scanner.',
        )
        return
      }
      setCameraMsg('Hold the barcode steady inside the green box…')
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
      setCameraMsg('Please allow camera access, or use a USB barcode scanner / Snap Photo.')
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
        showToast('ok', `Photo saved & barcode ${detectedCode} detected!`)
      } else {
        showToast('ok', 'Pack photo saved and ready.')
      }
    } catch {
      showToast('err', 'Could not read that photo. Please try again.')
    }
  }

  const openAddModal = (mode: IntakeMode = 'photo') => {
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

  // Transaction 1: Complete Sale (Sweet-Alert confirmation first!)
  const executeCheckout = async () => {
    if (!user || cart.length === 0) return
    setConfirmBusy(true)
    try {
      const soldSnapshot = cartDetails.map((d) => ({
        name: d.med.name,
        remaining: d.med.stockQty - d.qty,
        reorderLevel: d.med.reorderLevel,
      }))
      const sale = await pharmacyDb.commitSale({
        cart,
        discountNgn: cleanDiscount,
        paymentMethod,
        customerName,
        customerPhone,
        actor: user,
      })
      setConfirmConfig(null)
      setCart([])
      setCustomerName('')
      setCustomerPhone('')
      setDiscountNgn('')
      setReceiptSale(sale)
      await loadAll()

      void sendAppNotification({
        title: `Sale Completed — ${formatNaira(sale.netTotalNgn)}`,
        body: `Receipt ${sale.receiptNo} (${PAYMENT_LABEL[sale.paymentMethod]}) for ${sale.customerName}.`,
        tag: `sale-${sale.id}`,
        url: '/portal/pharmacy',
      })

      const newlyLow = soldSnapshot.find((item) => item.remaining <= item.reorderLevel)
      if (newlyLow) {
        void sendAppNotification({
          title: `Running Low: ${newlyLow.name}`,
          body: `Only ${newlyLow.remaining} left in stock. Please plan a restock soon.`,
          tag: `low-${newlyLow.name}`,
          url: '/portal/pharmacy',
        })
      }

      if (navigator.onLine && apiBridge.getToken()) {
        void apiBridge.syncPharmacyToMySql().catch(() => {})
      }
      showToast('ok', `Sale ${sale.receiptNo} completed.`)
    } catch (err) {
      setConfirmConfig(null)
      showToast('err', err instanceof Error ? err.message : 'Could not complete sale.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const handleCheckoutSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user || cartDetails.length === 0) return
    const totalUnits = cartDetails.reduce((sum, item) => sum + item.qty, 0)
    setConfirmConfig({
      tone: 'success',
      title: 'Are you sure you want to finish this sale?',
      message: 'Please check the customer payment and items below before printing the receipt.',
      details: [
        { label: 'Customer', value: customerName.trim() || 'Walk-In Customer' },
        { label: 'Items', value: `${cartDetails.length} medicine(s) (${totalUnits} units)` },
        { label: 'Payment Method', value: PAYMENT_LABEL[paymentMethod] },
        ...(cleanDiscount > 0
          ? [{ label: 'Discount', value: `−${formatNaira(cleanDiscount)}` }]
          : []),
        { label: 'Amount to Collect', value: formatNaira(cartNetTotal), highlight: true },
      ],
      confirmLabel: 'Yes, Complete Sale',
      cancelLabel: 'Go Back',
      onConfirm: executeCheckout,
    })
  }

  // Transaction 2: Protocol-Compliant Receive Stock (GRN Modal + Sweet-Alert confirmation)
  const openRestockModal = (med: PharmacyMedicine) => {
    setRestockMed(med)
    setRestockUnits('20')
    setRestockDate(new Date().toISOString().slice(0, 10))
    setRestockBatch(med.batchNumber)
    setRestockExpiry(med.expiryDate)
    setRestockSupplier('')
    setRestockInvoice('')
    setRestockCost(String(med.costPriceNgn))
    setRestockPrice(String(med.sellingPriceNgn))
    setRestockNotes('')
  }

  const handleReceiveStockSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!restockMed) return
    const unitsNum = Math.round(Number(restockUnits) || 0)
    if (unitsNum <= 0) {
      showToast('err', 'Please enter at least 1 unit to add.')
      return
    }
    const costNum = Math.max(0, Math.round(Number(restockCost) || 0))
    const priceNum = Math.max(0, Math.round(Number(restockPrice) || 0))
    const totalCost = unitsNum * costNum
    const dateStr = restockDate.trim() || new Date().toISOString().slice(0, 10)
    const supplierStr = restockSupplier.trim() || 'Direct Supplier'

    setConfirmConfig({
      tone: 'confirm',
      title: 'Confirm Stock Intake (GRN)?',
      message: 'This will update shelf stock and save an official Goods Received record for Admin & Auditor review.',
      details: [
        { label: 'Medicine', value: restockMed.name },
        { label: 'Date Added', value: dateStr },
        { label: 'Units Added', value: `+${unitsNum} ${restockMed.unit}`, highlight: true },
        {
          label: 'Shelf Stock Change',
          value: `${restockMed.stockQty} → ${restockMed.stockQty + unitsNum} ${restockMed.unit}`,
        },
        { label: 'Batch / Expiry', value: `${restockBatch.trim() || restockMed.batchNumber} · Exp ${restockExpiry || restockMed.expiryDate}` },
        { label: 'Supplier', value: `${supplierStr}${restockInvoice.trim() ? ` (Inv: ${restockInvoice.trim()})` : ''}` },
        { label: 'Total Cost Value', value: formatNaira(totalCost) },
      ],
      confirmLabel: `Yes, Receive +${unitsNum} Units`,
      cancelLabel: 'Review Details',
      onConfirm: async () => {
        setConfirmBusy(true)
        try {
          const { intake } = await pharmacyDb.receiveStock(
            {
              medicineId: restockMed.id,
              unitsAdded: unitsNum,
              dateAdded: dateStr,
              batchNumber: restockBatch.trim() || restockMed.batchNumber,
              expiryDate: restockExpiry || restockMed.expiryDate,
              supplierName: supplierStr,
              invoiceRef: restockInvoice.trim(),
              unitCostNgn: costNum,
              sellingPriceNgn: priceNum,
              notes: restockNotes.trim(),
            },
            user,
          )
          setConfirmConfig(null)
          setRestockMed(null)
          await loadAll()
          if (navigator.onLine && apiBridge.getToken()) {
            void apiBridge.syncPharmacyToMySql().catch(() => {})
          }
          void sendAppNotification({
            title: `Stock Received — ${intake.grnNumber}`,
            body: `+${intake.unitsAdded} ${intake.unit} of ${intake.medicineName} recorded on ${intake.dateAdded}.`,
            tag: `grn-${intake.id}`,
            url: '/portal/pharmacy',
          })
          showToast('ok', `Recorded ${intake.grnNumber}: +${intake.unitsAdded} ${intake.unit} added to ${intake.medicineName}.`)
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not receive stock.')
        } finally {
          setConfirmBusy(false)
        }
      },
    })
  }

  // Transaction 3: Add New Medicine Product (Sweet-Alert confirmation first!)
  const handleAddMedicineSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newName.trim()) return
    const priceNum = Number(newPrice) || 0
    const qtyNum = Number(newQty) || 0
    setConfirmConfig({
      tone: 'confirm',
      title: 'Are you sure you want to save this new medicine?',
      message: 'This medicine will be added to your pharmacy stock immediately and synced when online.',
      details: [
        { label: 'Medicine Name', value: newName.trim() },
        { label: 'Category', value: newCat },
        { label: 'Date Added', value: newDateAdded || new Date().toISOString().slice(0, 10) },
        { label: 'Opening Stock', value: `+${qtyNum} ${newUnit.trim() || 'Pack'}` },
        ...(newSupplier.trim() ? [{ label: 'Supplier', value: newSupplier.trim() }] : []),
        { label: 'Selling Price', value: formatNaira(priceNum), highlight: true },
      ],
      confirmLabel: 'Yes, Save Medicine',
      cancelLabel: 'Edit Details',
      onConfirm: async () => {
        setConfirmBusy(true)
        try {
          const saved = await pharmacyDb.upsertMedicine(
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
              stockQty: qtyNum,
              reorderLevel: Number(newReorder) || 10,
              costPriceNgn: Number(newCost) || 0,
              sellingPriceNgn: priceNum,
              discountEligible: newDiscountable,
              dateAdded: newDateAdded || new Date().toISOString().slice(0, 10),
              supplierName: newSupplier.trim(),
              invoiceRef: newInvoice.trim(),
            },
            user,
          )
          setConfirmConfig(null)
          closeAddModal()
          setNewName('')
          setNewSku('')
          setNewBarcode('')
          setNewPhotoDataUrl('')
          setNewBatch('')
          setNewNafdac('')
          setNewSupplier('')
          setNewInvoice('')
          await loadAll()
          if (navigator.onLine && apiBridge.getToken()) {
            void apiBridge.syncPharmacyToMySql().catch(() => {})
          }
          void sendAppNotification({
            title: 'New Medicine Added',
            body: `${saved.name} (${saved.stockQty} ${saved.unit}) is now ready for sale.`,
            tag: `add-${saved.id}`,
            url: '/portal/pharmacy',
          })
          showToast('ok', `${saved.name} saved to pharmacy stock.`)
        } catch (err) {
          setConfirmConfig(null)
          showToast('err', err instanceof Error ? err.message : 'Could not save medicine.')
        } finally {
          setConfirmBusy(false)
        }
      },
    })
  }

  const handleEnableAlerts = async () => {
    const next = await requestNotificationPermission()
    setNotifState(next)
    if (next === 'ios-needs-install') {
      showToast(
        'ok',
        'On iPhone/iPad: tap Share (bottom bar) -> "Add to Home Screen", then open Fast2Care to turn on alerts.',
      )
    } else if (next === 'granted') {
      showToast('ok', 'Device notifications are now active!')
    } else if (next === 'denied') {
      showToast('err', 'Notifications are blocked in your browser settings. Please allow them.')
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
    showToast('ok', 'Pharmacy backup file downloaded.')
  }

  if (showWelcome) {
    return (
      <div className="portal-page pharmacy-welcome-page">
        <section className="pharmacy-welcome-card" aria-labelledby="pharmacy-welcome-title">
          <div className="pharmacy-welcome-mark" aria-hidden="true">
            <span>F2C</span>
          </div>
          <p className="pharmacy-welcome-eyebrow">Your pharmacy workspace</p>
          <h1 id="pharmacy-welcome-title">
            {getTimeGreeting(new Date())}, {user?.fullName.split(' ')[0] || 'there'}.
          </h1>
          <p className="pharmacy-welcome-subtitle">Hope you’re having a nice day.</p>
          <p className="pharmacy-welcome-note">“{welcomeNote}”</p>
          <div className="pharmacy-welcome-time">
            <Clock size={16} aria-hidden="true" />
            <span>
              Signed in at{' '}
              {loginAt.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>
          <button
            type="button"
            className="pharmacy-welcome-continue"
            onClick={() => setShowWelcome(false)}
          >
            Continue to dashboard <span aria-hidden="true">→</span>
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="portal-page">
      {/* Stylish Pharmacy Status & Action Hero Strip */}
      <div className="rx-hero-banner">
        <div className="rx-hero-left">
          <div className="rx-live-status-row">
            <span className={isOnline ? 'rx-conn-badge online' : 'rx-conn-badge offline'}>
              <span className="rx-pulse-dot" />
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>

            {pendingSync > 0 && (
              <span className="rx-sync-chip mono-num">{pendingSync} Pending Sync</span>
            )}
          </div>

          <h1>Fast2Care Pharmacy Counter</h1>
          <p>
            Fast, simple counter for dispensing medicines, managing stock, and printing receipts.
          </p>
        </div>

        <div className="rx-hero-actions">
          {notifState !== 'unsupported' && (
            <button
              type="button"
              className={
                notifState === 'granted' ? 'rx-hero-btn glass active' : 'rx-hero-btn glass'
              }
              onClick={handleEnableAlerts}
            >
              {notifState === 'granted' ? <BellRing size={16} /> : <Bell size={16} />}
              <span>
                {notifState === 'granted'
                  ? 'Alerts Active'
                  : notifState === 'ios-needs-install'
                    ? 'iOS Alert Guide'
                    : 'Turn On Alerts'}
              </span>
            </button>
          )}

          <button type="button" className="rx-hero-btn glass" onClick={handleExportBackup}>
            <Download size={16} />
            <span>Backup</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="rx-hero-btn primary"
              onClick={() => openAddModal('photo')}
            >
              <Plus size={16} />
              <span>Add New Stock</span>
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className={toast.type === 'ok' ? 'portal-alert ok' : 'portal-alert err'} role="status">
          <CheckCircle2 size={18} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Simple-English Icon Navigation Tabs */}
      <div className="rx-tabs-bar">
        <button
          type="button"
          className={tab === 'dashboard' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('dashboard')}
        >
          <LayoutDashboard size={17} />
          <span>Dashboard</span>
        </button>
        <button
          type="button"
          className={tab === 'pos' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('pos')}
        >
          <ShoppingCart size={17} />
          <span>Sell Medicine (POS)</span>
          {cart.length > 0 && <em className="rx-tab-count mono-num">{cart.length}</em>}
        </button>
        <button
          type="button"
          className={tab === 'inventory' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('inventory')}
        >
          <Package size={17} />
          <span>Stock &amp; Shelves ({medicines.length})</span>
        </button>
        <button
          type="button"
          className={tab === 'sales' ? 'rx-tab-btn active' : 'rx-tab-btn'}
          onClick={() => setTab('sales')}
        >
          <Receipt size={17} />
          <span>Past Receipts ({sales.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="portal-card">Loading pharmacy shelves and sales…</div>
      ) : tab === 'dashboard' ? (
        <div className="rx-dashboard-wrap">
          <div className="pharmacy-dashboard-summary">
            <div>
              <p className="portal-sub">Here?s the simple picture for today.</p>
              <h2>Today at a glance</h2>
            </div>
            <span className="pharmacy-stock-count">{medicines.length} medicines in stock</span>
          </div>

          <div className="rx-stat-grid pharmacy-simple-stats">
            <div className="rx-stat-card emerald">
              <div className="rx-stat-icon"><Banknote size={22} /></div>
              <div>
                <span className="rx-stat-label">Sold today</span>
                <strong className="mono-num">{formatNaira(stats.todayRevenue)}</strong>
                <small>{stats.todayCount} sale{stats.todayCount === 1 ? '' : 's'} today</small>
              </div>
            </div>
            <button
              type="button"
              className="rx-stat-card amber clickable"
              onClick={() => { setStockFilter('low'); setTab('inventory') }}
            >
              <div className="rx-stat-icon"><AlertTriangle size={22} /></div>
              <div>
                <span className="rx-stat-label">Low stock</span>
                <strong className="mono-num">{stats.lowStockCount} item{stats.lowStockCount === 1 ? '' : 's'}</strong>
                <small>Open stock list</small>
              </div>
            </button>
            <button
              type="button"
              className="rx-stat-card coral clickable"
              onClick={() => { setStockFilter('expiring'); setTab('inventory') }}
            >
              <div className="rx-stat-icon"><Clock size={22} /></div>
              <div>
                <span className="rx-stat-label">Expiring soon</span>
                <strong className="mono-num">{stats.expiringCount} batch{stats.expiringCount === 1 ? '' : 'es'}</strong>
                <small>Check the stock list</small>
              </div>
            </button>
          </div>

          <div className="pharmacy-dashboard-summary pharmacy-actions-heading">
            <h2>What would you like to do?</h2>
          </div>
          <div className="rx-shortcuts-grid pharmacy-simple-actions">
            <button type="button" className="rx-shortcut-tile primary" onClick={() => setTab('pos')}>
              <ShoppingCart size={22} />
              <div><strong>Start new sale</strong><span>Find items and make a sale</span></div>
            </button>
            {isAdmin && (
              <button type="button" className="rx-shortcut-tile" onClick={() => setTab('inventory')}>
                <Package size={22} />
                <div><strong>Manage stock</strong><span>Review items and update quantities</span></div>
              </button>
            )}
            <button type="button" className="rx-shortcut-tile" onClick={() => setTab('sales')}>
              <Printer size={22} />
              <div><strong>View past sales</strong><span>{sales.length} saved receipt{sales.length === 1 ? '' : 's'}</span></div>
            </button>
          </div>
        </div>
      ) : tab === 'pos' ? (
        <div className="reception-grid">
          {/* Left: Fast Medicine Picker */}
          <div className="portal-card rx-sale-picker-card">
            <div className="studio-header-row rx-sale-card-heading">
              <div>
                <h2 style={{ margin: 0 }}>New sale</h2>
                <p className="portal-sub">Tap an item to add it. The price is shown on each item.</p>
              </div>
              {canDispense && (
                <button
                  type="button"
                  className="btn-portal-ghost accent"
                  onClick={() => openAddModal('barcode')}
                >
                  <ScanBarcode size={15} />
                  <span>Scan Barcode</span>
                </button>
              )}
            </div>

            <div className="studio-search-box" style={{ marginBottom: 10 }}>
              <Search size={17} />
              <input
                type="search"
                aria-label="Search medicine by name, SKU, or barcode"
                placeholder="Search by name (e.g. Panadol) or scan barcode"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handlePosSearchKeyDown}
              />
            </div>

            <div className="studio-cat-pills" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className={selectedCategory === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setSelectedCategory('all')}
              >
                All ({medicines.length})
              </button>
              {MED_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={selectedCategory === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="rx-pos-list rx-sale-products">
              {filteredMeds.length === 0 && (
                <div className="rx-sale-empty">
                  <Search size={20} />
                  <strong>{medicines.length === 0 ? 'No medicines in stock yet' : 'No matching medicines'}</strong>
                  <span>{medicines.length === 0 ? 'Add stock before starting a sale.' : 'Try another name, SKU, or barcode.'}</span>
                </div>
              )}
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
                          {med.sku} · {med.unit} · Left:{' '}
                          <b style={{ color: isLow ? '#b91c1c' : 'inherit' }}>{med.stockQty}</b>
                        </span>
                      </div>
                    </div>
                    <div className="rx-pos-right rx-sale-price">
                      <small>Per {med.unit}</small>
                      <strong className="mono-num pick-price">{formatNaira(med.sellingPriceNgn)}</strong>
                      {inCart > 0 && <span className="mono-num rx-cart-pill">×{inCart}</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right: Checkout Cart */}
          <form className="portal-card rx-sale-checkout-card" onSubmit={handleCheckoutSubmit}>
            <div className="rx-sale-card-heading">
              <div>
                <h2>Customer basket</h2>
                <p className="portal-sub">{cartDetails.length} item type{cartDetails.length === 1 ? '' : 's'} · prices update as you change quantities</p>
              </div>
              <span className="rx-sale-basket-count">{cartDetails.reduce((sum, item) => sum + item.qty, 0)} units</span>
            </div>

            {cartDetails.length === 0 ? (
              <div className="rx-sale-empty rx-sale-empty-basket">
                <ShoppingCart size={24} />
                <strong>Your basket is empty</strong>
                <span>Choose a medicine on the left. Its price and total will appear here.</span>
              </div>
            ) : (
              <div className="rx-cart-items">
                {cartDetails.map(({ med, qty, lineTotal }) => (
                  <div key={med.id} className="rx-cart-row">
                    <div className="rx-sale-line-info">
                      <strong>{med.name}</strong>
                      <span className="rx-sale-unit-price mono-num">{formatNaira(med.sellingPriceNgn)} each × {qty}</span>
                    </div>
                    <div className="rx-sale-line-actions">
                      <strong className="rx-sale-line-total mono-num">{formatNaira(lineTotal)}</strong>
                      <div className="rx-qty-stepper">
                        <button
                          type="button"
                          onClick={() => updateCartQty(med.id, qty - 1, med.stockQty)}
                          aria-label={`Remove one ${med.name}`}
                        >−</button>
                        <span className="mono-num">{qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(med.id, qty + 1, med.stockQty)}
                          aria-label={`Add one ${med.name}`}
                        >+</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Ultra-Simple 1-Tap Payment Method Selector */}
            <div className="pos-pay-block">
              <span className="pos-pay-label">How did the customer pay?</span>
              <div className="pos-pay-pills" role="group" aria-label="Payment method">
                {(
                  [
                    ['cash', 'Cash', Banknote],
                    ['transfer', 'Transfer', Smartphone],
                    ['card', 'POS Card', CreditCard],
                  ] as const
                ).map(([key, label, PayIcon]) => (
                  <button
                    key={key}
                    type="button"
                    className={paymentMethod === key ? 'pos-pay-pill active' : 'pos-pay-pill'}
                    onClick={() => setPaymentMethod(key)}
                  >
                    <PayIcon size={16} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Customer Name & Discount (hidden by default to keep POS super clean) */}
            <button
              type="button"
              className="pos-extras-toggle"
              onClick={() => setShowExtras((prev) => !prev)}
            >
              {showExtras
                ? '− Hide Customer Name & Discount'
                : '+ Add Customer Name or Discount (Optional)'}
            </button>

            {showExtras && (
              <div className="reception-fields-grid">
                <div className="form-field">
                  <label htmlFor="rx-cust">Customer Name</label>
                  <input
                    id="rx-cust"
                    type="text"
                    placeholder="e.g. Amina Yusuf (optional)"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="rx-phone">Phone</label>
                  <input
                    id="rx-phone"
                    type="tel"
                    placeholder="e.g. 080 1234 5678 (optional)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="rx-disc">Discount (₦)</label>
                  <input
                    id="rx-disc"
                    type="number"
                    min={0}
                    step={50}
                    placeholder="Optional, e.g. 200"
                    value={discountNgn}
                    onChange={(e) => setDiscountNgn(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="reception-total-bar">
              <div>
                <span>Customer pays</span>
                <strong className="mono-num">{formatNaira(cartNetTotal)}</strong>
              </div>
              <button
                type="submit"
                className="btn-login-submit inline"
                disabled={cartDetails.length === 0 || !canDispense}
              >
                <CheckCircle2 size={17} />
                <span>Finish Sale &amp; Print</span>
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
                className={inventoryView === 'shelves' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setInventoryView('shelves')}
              >
                Shelf Stock ({medicines.length})
              </button>
              <button
                type="button"
                className={inventoryView === 'history' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                onClick={() => setInventoryView('history')}
              >
                Stock Intake Log ({stockIntakes.length})
              </button>
            </div>
            <div className="studio-search-box" style={{ minWidth: 240 }}>
              <Search size={17} />
              <input
                type="search"
                placeholder={
                  inventoryView === 'history'
                    ? 'Search GRN, medicine, supplier, batch…'
                    : 'Find medicine or supplement on shelves…'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {inventoryView === 'history' ? (
            stockIntakes.length === 0 ? (
              <p className="portal-sub">
                No stock intake records yet. Click <strong>Receive Stock</strong> on any medicine to record a delivery with date, units added, batch, and supplier.
              </p>
            ) : (
              <div className="queue-list">
                {stockIntakes
                  .filter((intake) => {
                    const q = search.trim().toLowerCase()
                    if (!q) return true
                    return (
                      intake.grnNumber.toLowerCase().includes(q) ||
                      intake.medicineName.toLowerCase().includes(q) ||
                      intake.supplierName.toLowerCase().includes(q) ||
                      intake.batchNumber.toLowerCase().includes(q) ||
                      intake.invoiceRef.toLowerCase().includes(q)
                    )
                  })
                  .map((intake) => (
                    <div key={intake.id} className="queue-row">
                      <div>
                        <div className="queue-top-tags">
                          <span className="mono-num studio-code">{intake.grnNumber}</span>
                          <span className="req-status-pill st-completed">
                            +{intake.unitsAdded} {intake.unit}
                          </span>
                          <span className="studio-dept">Date Added: {intake.dateAdded}</span>
                          <span className="studio-dept">
                            {intake.intakeType === 'opening_stock' ? 'Opening Stock' : 'Restock'}
                          </span>
                          <span
                            className={
                              intake.syncStatus === 'synced'
                                ? 'req-status-pill st-completed'
                                : 'req-status-pill st-pending'
                            }
                          >
                            {intake.syncStatus === 'synced' ? 'Synced' : 'Local'}
                          </span>
                        </div>
                        <strong>{intake.medicineName}</strong>
                        <span className="queue-sub mono-num">
                          Stock: {intake.previousQty} → {intake.newQty} {intake.unit} · Batch{' '}
                          {intake.batchNumber} · Exp {intake.expiryDate} · Cost{' '}
                          <strong>{formatNaira(intake.totalCostNgn)}</strong> ({formatNaira(intake.unitCostNgn)}/unit)
                        </span>
                        <span className="queue-sub">
                          Supplier: {intake.supplierName}
                          {intake.invoiceRef ? ` · Invoice ${intake.invoiceRef}` : ''} · Received by{' '}
                          {intake.receivedBy}
                          {intake.notes ? ` · “${intake.notes}”` : ''}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )
          ) : (
            <>
              <div className="studio-cat-pills" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className={stockFilter === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setStockFilter('all')}
                >
                  All Stock ({medicines.length})
                </button>
                <button
                  type="button"
                  className={stockFilter === 'low' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setStockFilter('low')}
                >
                  Running Low ({stats.lowStockCount})
                </button>
                <button
                  type="button"
                  className={stockFilter === 'expiring' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setStockFilter('expiring')}
                >
                  Expiring Soon ({stats.expiringCount})
                </button>
              </div>

              <div className="studio-cat-pills" style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  className={selectedCategory === 'all' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                  onClick={() => setSelectedCategory('all')}
                >
                  All Groups
                </button>
                {MED_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={selectedCategory === cat ? 'studio-cat-pill active' : 'studio-cat-pill'}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="queue-list">
                {filteredMeds.map((med) => {
                  const low = med.stockQty <= med.reorderLevel
                  const exp = isExpiringSoon(med.expiryDate, 60)
                  const lastIntake = stockIntakes.find((i) => i.medicineId === med.id)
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
                            {low && <span className="flag-pill flag-high">Running Low</span>}
                            {exp && (
                              <span className="flag-pill flag-low">Expires {med.expiryDate}</span>
                            )}
                          </div>
                          <strong>{med.name}</strong>
                          <span className="queue-sub mono-num">
                            In Stock: {med.stockQty} {med.unit} · Batch {med.batchNumber} · Exp{' '}
                            {med.expiryDate} · <strong>{formatNaira(med.sellingPriceNgn)}</strong>
                            {lastIntake
                              ? ` · Last Added: +${lastIntake.unitsAdded} on ${lastIntake.dateAdded}`
                              : ''}
                          </span>
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="studio-card-actions">
                          <button
                            type="button"
                            className="btn-portal-ghost accent"
                            onClick={() => openRestockModal(med)}
                          >
                            <Plus size={14} />
                            <span>Receive Stock</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="portal-card">
          <h2>Past Receipts ({sales.length})</h2>
          {sales.length === 0 ? (
            <p className="portal-sub">
              No sales yet. Tap &ldquo;Sell Medicine (POS)&rdquo; to serve a customer.
            </p>
          ) : (
            <div className="queue-list">
              {sales.map((sale) => (
                <div key={sale.id} className="queue-row">
                  <div>
                    <div className="queue-top-tags">
                      <span className="mono-num studio-code">{sale.receiptNo}</span>
                      <span
                        className={
                          sale.syncStatus === 'synced'
                            ? 'req-status-pill st-completed'
                            : 'req-status-pill st-pending'
                        }
                      >
                        {sale.syncStatus === 'synced' ? 'Synced to Server' : 'Saved on Device'}
                      </span>
                    </div>
                    <strong>
                      {sale.customerName} — {sale.items.length} item(s) ·{' '}
                      <span className="mono-num">{formatNaira(sale.netTotalNgn)}</span>
                    </strong>
                    <span className="queue-sub">
                      {new Date(sale.createdAt).toLocaleString('en-NG')} ·{' '}
                      {PAYMENT_LABEL[sale.paymentMethod]} · Cashier: {sale.dispensedBy}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-portal-ghost"
                    onClick={() => setReceiptSale(sale)}
                  >
                    <Printer size={15} />
                    <span>Print Receipt</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3-Way Add New Stock Modal (Snap Photo | Barcode Scanner | Manual Entry) */}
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
                <span className="portal-kicker">PHARMACY INVENTORY</span>
                <h2>Add or Scan Medicine</h2>
              </div>
              <button type="button" className="btn-portal-ghost" onClick={closeAddModal}>
                Close
              </button>
            </div>

            <div className="studio-modal-body">
              {isAdmin && (
                <div className="studio-cat-pills" style={{ marginBottom: 16 }}>
                  <button
                    type="button"
                    className={intakeMode === 'photo' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                    onClick={() => {
                      stopCamera()
                      setIntakeMode('photo')
                    }}
                  >
                    1. Snap Photo
                  </button>
                  <button
                    type="button"
                    className={intakeMode === 'barcode' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                    onClick={() => setIntakeMode('barcode')}
                  >
                    2. Scan Barcode
                  </button>
                  <button
                    type="button"
                    className={intakeMode === 'manual' ? 'studio-cat-pill active' : 'studio-cat-pill'}
                    onClick={() => {
                      stopCamera()
                      setIntakeMode('manual')
                    }}
                  >
                    3. Type Manually
                  </button>
                </div>
              )}

              {intakeMode === 'photo' && (
                <div className="intake-panel">
                  <p className="portal-sub">
                    Take a quick photo of the medicine pack. We save a crisp thumbnail and check if
                    there is a barcode in the photo.
                  </p>
                  <div className="intake-photo-box">
                    {newPhotoDataUrl ? (
                      <img
                        src={newPhotoDataUrl}
                        alt="Captured medicine pack"
                        className="intake-photo-preview"
                      />
                    ) : (
                      <div className="intake-photo-placeholder">No photo yet</div>
                    )}
                    <div className="intake-photo-actions">
                      <label className="btn-login-submit inline" style={{ cursor: 'pointer' }}>
                        <Camera size={16} />
                        <span>Take / Pick Photo</span>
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

              {intakeMode === 'barcode' && (
                <div className="intake-panel">
                  <p className="portal-sub">
                    Scan with your camera OR use a USB barcode scanner gun below. If the medicine is
                    already in stock, you can sell or restock it in 1 click.
                  </p>

                  <div className="intake-scan-row">
                    <input
                      type="text"
                      placeholder="Click here for USB scanner gun or type barcode…"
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
                      Find
                    </button>
                    {!cameraActive ? (
                      <button
                        type="button"
                        className="btn-login-submit inline"
                        onClick={handleStartCameraScanner}
                      >
                        <Camera size={16} />
                        <span>Open Camera</span>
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
                      <ScanBarcode size={17} />
                      <span>{cameraMsg}</span>
                    </div>
                  )}

                  {scannedMatch && (
                    <div className="scanned-match-card">
                      <div>
                        <strong>{scannedMatch.name}</strong>
                        <span className="mono-num">
                          {scannedMatch.sku} · Stock: {scannedMatch.stockQty} ·{' '}
                          {formatNaira(scannedMatch.sellingPriceNgn)}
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
                            showToast('ok', `Added ${scannedMatch.name} to basket.`)
                          }}
                        >
                          Add to Basket
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn-portal-ghost accent"
                            onClick={() => {
                              closeAddModal()
                              openRestockModal(scannedMatch)
                            }}
                          >
                            Receive Stock
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isAdmin && intakeMode !== 'barcode' && (
                <form onSubmit={handleAddMedicineSubmit}>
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
                      <label htmlFor="med-barcode">Barcode Number</label>
                      <input
                        id="med-barcode"
                        type="text"
                        placeholder="e.g. 6154000010999"
                        value={newBarcode}
                        onChange={(e) => setNewBarcode(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-sku">Item Code (SKU)</label>
                      <input
                        id="med-sku"
                        type="text"
                        placeholder="RX-037"
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-cat">Medicine Group</label>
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
                      <label htmlFor="med-unit">Pack / Unit</label>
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
                      <label htmlFor="med-nafdac">NAFDAC Number</label>
                      <input
                        id="med-nafdac"
                        type="text"
                        value={newNafdac}
                        onChange={(e) => setNewNafdac(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-date">Date Added</label>
                      <input
                        id="med-date"
                        type="date"
                        value={newDateAdded}
                        onChange={(e) => setNewDateAdded(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-supplier">Supplier / Distributor</label>
                      <input
                        id="med-supplier"
                        type="text"
                        placeholder="e.g. Fidson Kano Wholesale"
                        value={newSupplier}
                        onChange={(e) => setNewSupplier(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-invoice">Invoice / Waybill No.</label>
                      <input
                        id="med-invoice"
                        type="text"
                        placeholder="Optional invoice ref"
                        value={newInvoice}
                        onChange={(e) => setNewInvoice(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-qty">Units Added (Opening Stock)</label>
                      <input
                        id="med-qty"
                        type="number"
                        min={0}
                        value={newQty}
                        onChange={(e) => setNewQty(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-reorder">Warn When Below</label>
                      <input
                        id="med-reorder"
                        type="number"
                        min={0}
                        value={newReorder}
                        onChange={(e) => setNewReorder(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="med-cost">Buying Cost (₦)</label>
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
                    <span>Allow Fast2Care special customer discount on this item</span>
                  </label>
                  <div className="studio-modal-foot">
                    <button type="button" className="btn-portal-ghost" onClick={closeAddModal}>
                      Cancel
                    </button>
                    <button type="submit" className="btn-login-submit inline">
                      Save New Medicine
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Protocol-Compliant Receive Stock (GRN) Modal */}
      {restockMed && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Receive Pharmacy Stock"
        >
          <div className="studio-modal">
            <div className="studio-modal-head">
              <div>
                <span className="portal-kicker">GOODS RECEIVED NOTE (GRN PROTOCOL)</span>
                <h2>Receive Stock — {restockMed.name}</h2>
              </div>
              <button
                type="button"
                className="btn-portal-ghost"
                onClick={() => setRestockMed(null)}
              >
                Close
              </button>
            </div>

            <form className="studio-modal-body" onSubmit={handleReceiveStockSubmit}>
              <div className="portal-alert ok" style={{ marginBottom: 14 }}>
                <Package size={16} />
                <span>
                  Current shelf stock:{' '}
                  <strong className="mono-num">
                    {restockMed.stockQty} {restockMed.unit}
                  </strong>{' '}
                  → New stock:{' '}
                  <strong className="mono-num">
                    {restockMed.stockQty + Math.max(0, Math.round(Number(restockUnits) || 0))}{' '}
                    {restockMed.unit}
                  </strong>{' '}
                  · Total Cost:{' '}
                  <strong className="mono-num">
                    {formatNaira(
                      Math.max(0, Math.round(Number(restockUnits) || 0)) *
                        Math.max(0, Math.round(Number(restockCost) || 0)),
                    )}
                  </strong>
                </span>
              </div>

              <div className="studio-cat-pills" style={{ marginBottom: 14 }}>
                {[10, 20, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={
                      Number(restockUnits) === preset ? 'studio-cat-pill active' : 'studio-cat-pill'
                    }
                    onClick={() => setRestockUnits(String(preset))}
                  >
                    +{preset} {restockMed.unit}
                  </button>
                ))}
              </div>

              <div className="studio-meta-grid">
                <div className="form-field">
                  <label htmlFor="grn-units">Units Added ({restockMed.unit}) *</label>
                  <input
                    id="grn-units"
                    type="number"
                    min={1}
                    value={restockUnits}
                    onChange={(e) => setRestockUnits(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-date">Date Added *</label>
                  <input
                    id="grn-date"
                    type="date"
                    value={restockDate}
                    onChange={(e) => setRestockDate(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-supplier">Supplier / Distributor *</label>
                  <input
                    id="grn-supplier"
                    type="text"
                    placeholder="e.g. Fidson Distributor Kano"
                    value={restockSupplier}
                    onChange={(e) => setRestockSupplier(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-invoice">Invoice / Waybill Ref</label>
                  <input
                    id="grn-invoice"
                    type="text"
                    placeholder="e.g. INV-2026-4412"
                    value={restockInvoice}
                    onChange={(e) => setRestockInvoice(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-batch">Batch / Lot Number *</label>
                  <input
                    id="grn-batch"
                    type="text"
                    value={restockBatch}
                    onChange={(e) => setRestockBatch(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-expiry">Expiry Date *</label>
                  <input
                    id="grn-expiry"
                    type="date"
                    value={restockExpiry}
                    onChange={(e) => setRestockExpiry(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-cost">Unit Buying Cost (₦)</label>
                  <input
                    id="grn-cost"
                    type="number"
                    min={0}
                    value={restockCost}
                    onChange={(e) => setRestockCost(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="grn-price">Selling Price (₦)</label>
                  <input
                    id="grn-price"
                    type="number"
                    min={0}
                    value={restockPrice}
                    onChange={(e) => setRestockPrice(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field" style={{ marginTop: 10 }}>
                <label htmlFor="grn-notes">Receiving Notes / Quality Check</label>
                <input
                  id="grn-notes"
                  type="text"
                  placeholder="e.g. Seals intact, NAFDAC verified, carton checked"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                />
              </div>

              <div className="studio-modal-foot">
                <button
                  type="button"
                  className="btn-portal-ghost"
                  onClick={() => setRestockMed(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-login-submit inline">
                  <CheckCircle2 size={15} />
                  <span>Record Stock Intake</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Compact 1-Page Printable Pharmacy Receipt Modal */}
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
                  <Printer size={16} />
                  <span>Print Receipt</span>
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
                  <span>Total Paid ({PAYMENT_LABEL[receiptSale.paymentMethod]}):</span>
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

      {/* Stylish Sweet-Alert "Are You Sure?" Confirmation Dialog */}
      <SweetConfirmModal
        config={confirmConfig}
        busy={confirmBusy}
        onClose={() => setConfirmConfig(null)}
      />
    </div>
  )
}
