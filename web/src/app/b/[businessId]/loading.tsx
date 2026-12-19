// Shown at once while a business page loads, so a click never feels stuck.
// The sidebar stays; only the main area shows these placeholder blocks.
export default function Loading() {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 32, width: 220 }} />
      <div className="skel" style={{ height: 120 }} />
      <div className="skel" style={{ height: 240 }} />
    </div>
  );
}
