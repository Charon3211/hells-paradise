/** Static grain + scanline overlays (film texture, ~0.05 opacity). */
export function FXLayer(): JSX.Element {
  return (
    <>
      <div className="fx-layer fx-grain" aria-hidden="true" />
      <div className="fx-layer fx-scanlines" aria-hidden="true" />
    </>
  );
}
