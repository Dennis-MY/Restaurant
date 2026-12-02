import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatPrice } from '../utils/format';

function isValidLuhn(digits) {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function formatCardNumber(val) {
  return val
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

export function PaymentModal({ open, onClose, tableNumber, total, restaurantName, onConfirmPayment }) {
  const [method, setMethod] = useState('tarjeta'); // 'tarjeta' | 'yape' | 'efectivo'
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [yapeCode, setYapeCode] = useState('');
  const [cashNote, setCashNote] = useState('');
  const [yapeQr, setYapeQr] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const payload = `PAGO|${restaurantName}|Mesa-${tableNumber}|S/${Number(total || 0).toFixed(2)}`;
    QRCode.toDataURL(payload, { width: 180, margin: 2 })
      .then(setYapeQr)
      .catch(console.error);
  }, [open, restaurantName, tableNumber, total]);

  if (!open) return null;

  const fillDemoCard = () => {
    setCardName('Cliente Demo');
    setCardNumber('4242 4242 4242 4242');
    setCardExpiry('12/28');
    setCardCvv('123');
    setError('');
  };

  const handlePay = async (e) => {
    e.preventDefault();
    setError('');

    let refText = '';
    if (method === 'tarjeta') {
      const digits = cardNumber.replace(/\D/g, '');
      if (!cardName.trim()) {
        setError('Ingresa el nombre del titular.');
        return;
      }
      if (!isValidLuhn(digits)) {
        setError('Número de tarjeta inválido (prueba con 4242 4242 4242 4242).');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Fecha inválida. Usa formato MM/AA.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setError('CVV inválido (3 o 4 dígitos).');
        return;
      }
      refText = `Tarjeta •••• ${digits.slice(-4)}`;
    } else if (method === 'yape') {
      if (yapeCode.trim().length < 4) {
        setError('Ingresa el código de operación de Yape/Plin (mín. 4 dígitos).');
        return;
      }
      refText = `Yape/Plin Op: ${yapeCode.trim()}`;
    } else {
      refText = cashNote.trim() ? `Efectivo (${cashNote.trim()})` : 'Efectivo en mesa';
    }

    setProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 1100));
      await onConfirmPayment({ method, refText });
      onClose();
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="modal-backdrop open"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !processing) onClose();
      }}
    >
      <form className="modal-sheet" onSubmit={handlePay}>
        <div className="modal-header">
          <div>
            <h3 style={{ fontWeight: 900, fontSize: '1.15rem' }}>💳 Pagar Cuenta — Mesa {tableNumber}</h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              🧪 Pasarela simulada de demostración (sin cobro real)
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '6px 12px' }}
            disabled={processing}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--primary-soft)',
              padding: '10px 14px',
              borderRadius: 12,
            }}
          >
            <span style={{ fontWeight: 700, color: 'var(--primary)' }}>Total a pagar</span>
            <strong style={{ fontSize: '1.3rem', color: 'var(--primary)' }}>{formatPrice(total)}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { id: 'tarjeta', label: '💳 Tarjeta' },
              { id: 'yape', label: '📱 Yape / Plin' },
              { id: 'efectivo', label: '💵 Efectivo' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`btn ${method === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '9px 6px', fontSize: '0.84rem' }}
                onClick={() => {
                  setMethod(tab.id);
                  setError('');
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {method === 'tarjeta' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: '0.76rem', padding: '5px 10px' }}
                  onClick={fillDemoCard}
                >
                  ✨ Usar tarjeta de prueba
                </button>
              </div>
              <div>
                <label className="form-label">Nombre del titular</label>
                <input
                  type="text"
                  className="text-input"
                  style={{ width: '100%' }}
                  placeholder="Como figura en la tarjeta"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Número de tarjeta</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="text-input"
                  style={{ width: '100%', letterSpacing: '0.08em' }}
                  placeholder="4242 4242 4242 4242"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Vencimiento (MM/AA)</label>
                  <input
                    type="text"
                    className="text-input"
                    style={{ width: '100%' }}
                    placeholder="12/28"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label">CVV</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    className="text-input"
                    style={{ width: '100%' }}
                    placeholder="123"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
              </div>
            </div>
          )}

          {method === 'yape' && (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Escanea el QR con <strong>Yape</strong> o <strong>Plin</strong> (Número: <strong>999 888 777</strong>) e ingresa el código de operación:
              </p>
              {yapeQr && (
                <img
                  src={yapeQr}
                  alt="QR Yape Plin"
                  style={{ width: 150, height: 150, borderRadius: 12, border: '1px solid var(--border)' }}
                />
              )}
              <div style={{ width: '100%', textAlign: 'left' }}>
                <label className="form-label">Código de operación (ej. 482910)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="text-input"
                  style={{ width: '100%', textAlign: 'center', fontWeight: 800, letterSpacing: '0.12em' }}
                  placeholder="482910"
                  maxLength={12}
                  value={yapeCode}
                  onChange={(e) => setYapeCode(e.target.value)}
                />
              </div>
            </div>
          )}

          {method === 'efectivo' && (
            <div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                El mesero se acercará a tu Mesa {tableNumber} para cobrar en efectivo y liberar tu mesa.
              </p>
              <label className="form-label">¿Con cuánto pagas? (opcional, para traer vuelto)</label>
              <input
                type="text"
                className="text-input"
                style={{ width: '100%' }}
                placeholder="Ej. Pago exacto / Billete de S/ 100"
                value={cashNote}
                onChange={(e) => setCashNote(e.target.value)}
              />
            </div>
          )}

          {error && (
            <div style={{ color: '#b91c1c', fontSize: '0.85rem', fontWeight: 700 }}>{error}</div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="submit"
            className="btn btn-success"
            style={{ width: '100%', padding: 13, fontSize: '1rem' }}
            disabled={processing}
          >
            {processing
              ? 'Procesando pago...'
              : method === 'efectivo'
                ? 'Solicitar cobro en mesa 💵'
                : `Confirmar pago (${formatPrice(total)}) ✅`}
          </button>
        </div>
      </form>
    </div>
  );
}
