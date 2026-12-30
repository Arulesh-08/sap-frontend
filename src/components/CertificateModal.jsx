import React, { useEffect, useState } from "react";
import BASE_URL from "../api/config.js";
import { getItem } from "../utils/storage.js";

function isSafePreviewUrl(url) {
  if (typeof url !== "string") return false;
  return (
    url.startsWith("blob:") ||
    url.startsWith("https://") ||
    url.startsWith("http://")
  );
}

function looksLikePdf(url = "") {
  const clean = String(url).split("?")[0].toLowerCase();
  return clean.endsWith(".pdf") || clean.includes("/raw/upload/");
}

export default function CertificateModal({ activity, currentStudentId, onClose }) {
  const [viewerUrl, setViewerUrl] = useState("");
  const [isPdf, setIsPdf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activity || !activity.proofUrl) return;

    const studentId = activity.studentId || currentStudentId;
    const activityId = activity.activityId || activity._id;
    const token = getItem("token");

    let cancelled = false;
    let createdBlobUrl = "";

    async function loadProofInline() {
      setLoading(true);
      setError("");
      setViewerUrl("");

      try {
        // 1. Primary secure path: authenticated inline proof proxy
        //    Serves BOTH images & PDFs with real magic-byte Content-Type and
        //    Content-Disposition: inline so the file renders directly on screen
        //    instead of breaking or forcing a download.
        if (studentId && activityId && token) {
          const res = await fetch(
            `${BASE_URL}/points/proof/${encodeURIComponent(studentId)}/${encodeURIComponent(activityId)}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );

          if (res.ok) {
            const blob = await res.blob();
            if (cancelled) return;

            const realType = (blob.type || "").toLowerCase();
            const pdfDetected = realType.includes("pdf") || looksLikePdf(activity.proofUrl);
            const typedBlob =
              realType && realType !== "application/octet-stream"
                ? blob
                : new Blob([blob], { type: pdfDetected ? "application/pdf" : "image/jpeg" });

            createdBlobUrl = URL.createObjectURL(typedBlob);
            setIsPdf(pdfDetected);
            setViewerUrl(createdBlobUrl);
            setLoading(false);
            return;
          }

          // If endpoint returned an explicit auth/not-found error (not 404 from old backend), surface it
          if (res.status === 401 || res.status === 403) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.message || "You are not authorized to view this certificate.");
          }
        }

        // 2. Fallback: fetch the direct URL into a blob so Cloudinary raw PDFs render
        //    inline instead of triggering a browser download.
        const rawUrl = String(activity.proofUrl);
        if (!isSafePreviewUrl(rawUrl)) {
          throw new Error("Invalid certificate URL.");
        }

        const directRes = await fetch(rawUrl);
        if (!directRes.ok) {
          throw new Error("Could not load certificate preview.");
        }
        const blob = await directRes.blob();
        if (cancelled) return;

        const pdfDetected =
          (blob.type || "").toLowerCase().includes("pdf") || looksLikePdf(rawUrl);
        const typedBlob = new Blob([blob], {
          type: pdfDetected
            ? "application/pdf"
            : blob.type && blob.type.startsWith("image/")
            ? blob.type
            : "image/jpeg",
        });

        createdBlobUrl = URL.createObjectURL(typedBlob);
        setIsPdf(pdfDetected);
        setViewerUrl(createdBlobUrl);
      } catch (err) {
        if (!cancelled) {
          // Last-resort safe inline fallback only for valid URLs
          if (isSafePreviewUrl(activity.proofUrl) && !err.message.includes("authorized")) {
            setIsPdf(looksLikePdf(activity.proofUrl));
            setViewerUrl(activity.proofUrl);
          } else {
            setError(err.message || "Unable to display certificate.");
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProofInline();

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [activity, currentStudentId]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (!activity || !activity.proofUrl) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        style={{ width: "min(96vw, 1000px)", maxHeight: "92vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Certificate Proof Viewer</h3>
            <p className="modal-subtitle">
              {activity.studentName ? `${activity.studentName} (${activity.rollNumber || "N/A"}) ` : ""}
              {activity.sapMark !== undefined && (
                <span style={{ marginLeft: "6px", color: "#1a7a4c", fontWeight: 700 }}>
                  [SAP Mark: {activity.sapMark} / 5]
                </span>
              )}
              {" — "}
              <strong>{activity.title}</strong> ({activity.category})
            </p>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close certificate viewer">
            ✕
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            minHeight: "65vh",
            maxHeight: "78vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "auto",
            padding: "16px",
          }}
        >
          {loading && (
            <p className="loading-state" style={{ margin: "auto" }}>
              Loading certificate proof...
            </p>
          )}

          {!loading && error && (
            <div className="alert alert-error" style={{ maxWidth: "480px" }}>
              {error}
            </div>
          )}

          {!loading && !error && viewerUrl && isSafePreviewUrl(viewerUrl) && (
            isPdf ? (
              <div className="pdf-container" style={{ width: "100%", height: "72vh" }}>
                <iframe
                  src={`${viewerUrl}#toolbar=1&navpanes=0`}
                  title="Certificate PDF Viewer"
                  className="pdf-iframe"
                  style={{ width: "100%", height: "100%", border: "none", borderRadius: "8px", background: "#fff" }}
                />
              </div>
            ) : (
              <div
                className="image-container"
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <img
                  src={viewerUrl}
                  alt="Certificate Proof"
                  className="certificate-img"
                  style={{
                    maxWidth: "100%",
                    maxHeight: "72vh",
                    width: "auto",
                    height: "auto",
                    objectFit: "contain",
                    borderRadius: "8px",
                    background: "#fff",
                  }}
                  onError={() => {
                    // If the browser still couldn't render it as an image, switch to PDF iframe view
                    setIsPdf(true);
                  }}
                />
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
