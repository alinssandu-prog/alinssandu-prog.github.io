import { useTilt } from '../hooks/useTilt.js';

export default function TiltCard({ className = '', style, onClick, children }) {
  const { ref, onMouseMove, onMouseLeave } = useTilt();

  return (
    <article
      ref={ref}
      className={`tilt ${className}`}
      style={style}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      data-cursor="hover"
    >
      {children}
    </article>
  );
}
