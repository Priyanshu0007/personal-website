"use client";

import { useMemo } from "react";
import { createPluginRegistration } from "@embedpdf/core";
import { EmbedPDF } from "@embedpdf/core/react";
import { usePdfiumEngine } from "@embedpdf/engines/react";
import {
  Viewport,
  ViewportPluginPackage,
} from "@embedpdf/plugin-viewport/react";
import { Scroller, ScrollPluginPackage } from "@embedpdf/plugin-scroll/react";
import {
  DocumentContent,
  DocumentManagerPluginPackage,
} from "@embedpdf/plugin-document-manager/react";
import {
  RenderLayer,
  RenderPluginPackage,
} from "@embedpdf/plugin-render/react";
import { ZoomPluginPackage } from "@embedpdf/plugin-zoom/react";
import { ZoomMode } from "@embedpdf/plugin-zoom";

interface ResumeViewerProps {
  resumeUrl: string;
}

export default function ResumeViewer({ resumeUrl }: ResumeViewerProps) {
  const { engine, isLoading } = usePdfiumEngine();

  const plugins = useMemo(() => {
    if (!resumeUrl) return [];
    return [
      createPluginRegistration(DocumentManagerPluginPackage, {
        initialDocuments: [{ url: resumeUrl }],
      }),
      createPluginRegistration(ViewportPluginPackage),
      createPluginRegistration(ScrollPluginPackage),
      createPluginRegistration(RenderPluginPackage),
      createPluginRegistration(ZoomPluginPackage, {
        defaultZoomLevel: ZoomMode.FitWidth,
      }),
    ];
  }, [resumeUrl]);

  if (!resumeUrl) {
    return (
      <div className="text-text-muted flex h-full items-center justify-center font-mono text-xs tracking-[0.08em] uppercase">
        Resume URL not provided
      </div>
    );
  }

  if (isLoading || !engine) {
    return (
      <div
        role="status"
        className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center"
      >
        <span className="border-primary h-7 w-7 animate-spin rounded-full border-2 border-t-transparent" />
        <p className="!text-text-muted font-mono text-xs tracking-[0.08em] uppercase">
          Starting the PDF engine…
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full" data-lenis-prevent>
      <EmbedPDF engine={engine} plugins={plugins}>
        {({ activeDocumentId }) =>
          activeDocumentId && (
            <DocumentContent documentId={activeDocumentId}>
              {({ isLoaded }) =>
                isLoaded ? (
                  <Viewport
                    documentId={activeDocumentId}
                    style={{ backgroundColor: "transparent" }}
                  >
                    <Scroller
                      documentId={activeDocumentId}
                      renderPage={({ width, height, pageIndex }) => (
                        <div
                          style={{
                            width,
                            height,
                            margin: "0 auto 12px auto",
                            backgroundColor: "white",
                          }}
                        >
                          <RenderLayer
                            documentId={activeDocumentId}
                            pageIndex={pageIndex}
                          />
                        </div>
                      )}
                    />
                  </Viewport>
                ) : (
                  <div
                    role="status"
                    className="text-text-muted flex h-full items-center justify-center font-mono text-xs tracking-[0.08em] uppercase"
                  >
                    Opening the resume…
                  </div>
                )
              }
            </DocumentContent>
          )
        }
      </EmbedPDF>
    </div>
  );
}
