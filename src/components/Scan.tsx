import { useRef, useEffect } from "react";
export default function Scan({ done }: any) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let control,
      closed = false;
    import("@zxing/browser")
      .then(async ({ BrowserQRCodeReader }) => {
        if (closed) return;
        control = await new BrowserQRCodeReader().decodeFromVideoDevice(
          undefined,
          ref.current,
          (r, e, c) => {
            if (r && !closed) {
              c.stop();
              done(r.getText());
            }
          },
        );
        if (closed) control.stop();
      })
      .catch((e) => {
        alert(e.message);
        done("");
      });
    return () => {
      closed = true;
      control?.stop();
    };
  }, []);
  return (
    <section>
      <video ref={ref} />
      <button onClick={() => done("")}>Close camera</button>
    </section>
  );
}
