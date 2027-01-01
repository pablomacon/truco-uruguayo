import { useEffect, useRef } from 'react';

interface RulesDialogProps {
  open: boolean;
  onClose: () => void;
}

export function RulesDialog({ open, onClose }: RulesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without native closedby support
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      id="rules-dialog"
      className="rules-dialog"
      aria-labelledby="rules-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
    >
      <div className="dialog-header">
        <h1 id="rules-dialog-title">Reglas del Truco Uruguayo</h1>
        <form method="dialog">
          <button type="submit" className="icon-btn" value="close" autoFocus>
            Cerrar
          </button>
        </form>
      </div>
      <div className="rules-body">
        <div>
          <h2>Muestra y Piezas</h2>
          <p>
            Se juega con 40 cartas españolas (sin 8 ni 9). Al repartir se da vuelta la{' '}
            <strong>muestra</strong>. Las cartas del mismo palo de valores{' '}
            <strong>2 &gt; 4 &gt; 5 &gt; 11 &gt; 10</strong> son las <strong>piezas</strong> y le ganan a todo.
          </p>
          <p>
            Si la muestra es una de esas 5 cartas, el <strong>12 (alcahuete)</strong> de ese palo toma su lugar y valor.
          </p>
        </div>

        <div>
          <h2>Jerarquía</h2>
          <ul>
            <li><strong>Piezas</strong> (palo de la muestra): 2 &gt; 4 &gt; 5 &gt; 11 &gt; 10</li>
            <li><strong>Matas</strong>: 1 de espadas &gt; 1 de bastos &gt; 7 de espadas &gt; 7 de oros</li>
            <li><strong>Comunes</strong>: 3 &gt; 2 &gt; 1 (copa/oro) &gt; 12 &gt; 11 &gt; 10 &gt; 7 (copa/basto) &gt; 6 &gt; 5 &gt; 4</li>
          </ul>
        </div>

        <div>
          <h2>Flor (obligatoria)</h2>
          <p>
            Tenés flor con <strong>3 del mismo palo</strong>, <strong>2 o más piezas</strong>, o{' '}
            <strong>1 pieza + 2 cartas del mismo palo</strong>. Si tenés flor, se canta antes de jugar o responder el envido.
          </p>
        </div>

        <div>
          <h2>Envido</h2>
          <p>
            Valores de las piezas: <strong>2=30, 4=29, 5=28, 11=27, 10=27</strong>. Con 1 pieza se suma con la carta
            más alta de las otras dos (10, 11 y 12 comunes valen 0). Sin piezas: 20 + dos del mismo palo.
          </p>
        </div>

        <div>
          <h2>Pardas</h2>
          <p>
            Empate en 1ª: define la 2ª. Empate en 2ª o 3ª: gana quien ganó la 1ª. Empate en las 3: gana la <strong>mano</strong>.
            A igualdad en envido o flor, también gana la <strong>mano</strong>.
          </p>
        </div>
      </div>
    </dialog>
  );
}
