import { useEffect, useRef, useState } from 'react';
import { askRestaurantAI, hasGeminiKey } from '../services/aiService';

const QUICK_PROMPTS = [
  '¿Qué me recomiendas hoy?',
  '¿Cuáles son las opciones más económicas?',
  '¿Cómo va mi pedido?',
];

export function RestaurantChat({
  restaurantName,
  tableCount,
  tableNumber,
  menu,
  tableOrders,
  apiKey,
  onCreateOrder,
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'model',
      text: `¡Hola! Soy el asistente virtual de ${restaurantName}. Pregúntame sobre nuestra carta, precios en Soles, ingredientes, tiempos de preparación o el estado de tu mesa.`,
    },
  ]);
  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const sendQuestion = async (text) => {
    const q = text.trim();
    if (!q || loading) return;

    const userMsg = { role: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const reply = await askRestaurantAI({
        question: q,
        history: messages,
        restaurantName,
        tableCount,
        tableNumber,
        menu,
        tableOrders,
        apiKey,
        onCreateOrder,
      });
      setMessages((prev) => [...prev, { role: 'model', text: reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: `⚠️ ${err.message || 'No pude responder en este momento.'}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <>
      <button
        type="button"
        className="ai-fab"
        onClick={() => setOpen((v) => !v)}
        aria-label="Abrir asistente del restaurante"
      >
        <span>🤖</span>
        <span>Asistente</span>
      </button>

      {open && (
        <section className="ai-chat-panel" role="dialog" aria-label="Asistente del restaurante">
          <div className="ai-chat-head">
            <div>
              <div style={{ fontWeight: 900, fontSize: '0.98rem' }}>🤖 Asistente de {restaurantName}</div>
              <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>
                {hasGeminiKey(apiKey) ? '🟢 Gemini 3.5 Flash Lite activo' : '🟡 Modo Local (agrega Gemini Key en Admin)'} · Mesa {tableNumber}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{ color: '#fff', fontWeight: 800, fontSize: '1.1rem', padding: '4px 8px' }}
              aria-label="Cerrar asistente"
            >
              ✕
            </button>
          </div>

          <div className="ai-chat-body">
            {messages.map((m, idx) => (
              <div key={idx} className={`ai-msg ${m.role === 'user' ? 'user' : 'bot'}`}>
                {m.text}
              </div>
            ))}
            {loading && <div className="ai-msg bot">Escribiendo...</div>}
            <div ref={endRef} />
          </div>

          <div className="ai-quick-row">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                className="ai-quick-chip"
                onClick={() => sendQuestion(qp)}
                disabled={loading}
              >
                {qp}
              </button>
            ))}
          </div>

          <form className="ai-chat-form" onSubmit={handleSubmit}>
            <input
              type="text"
              className="text-input"
              style={{ flex: 1, fontSize: '0.88rem', padding: '8px 10px' }}
              placeholder="Pregunta sobre platillos, precios o tu orden..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
            />
            <button type="submit" className="btn btn-primary" style={{ padding: '8px 14px' }} disabled={loading}>
              Enviar
            </button>
          </form>
        </section>
      )}
    </>
  );
}
