import { describe, it, expect } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import MediaGallery from "@/components/ui/MediaGallery";
import { renderWithUser } from "@/tests/helpers/render";

const IMAGES = [
  "https://cdn.jsdelivr.net/shot-1.png",
  "https://cdn.jsdelivr.net/shot-2.png",
  "https://cdn.jsdelivr.net/shot-3.png",
];

function renderGallery(
  props: Partial<Parameters<typeof MediaGallery>[0]> = {}
) {
  return renderWithUser(
    <MediaGallery
      images={IMAGES}
      title="Kanban"
      accentColor="#F59E0B"
      {...props}
    />
  );
}

/** The thumbnails in the grid (the lightbox adds a separate, priority image). */
const thumbnails = () =>
  screen
    .getAllByRole("img")
    .filter((img) => !img.hasAttribute("data-priority"));

const lightboxImage = () =>
  screen.getAllByRole("img").find((img) => img.hasAttribute("data-priority"));

const counter = () => screen.queryByText(/^\d{2} \/ \d{2}$/);

async function openAt(
  user: ReturnType<typeof renderGallery>["user"],
  index: number
) {
  const thumb = thumbnails()[index];
  if (!thumb) throw new Error(`No thumbnail at index ${index}`);
  await user.click(thumb);
  await screen.findByRole("button", { name: "Close lightbox" });
}

describe("<MediaGallery />", () => {
  describe("grid", () => {
    it("renders nothing when there are no images", () => {
      const { container } = renderGallery({ images: [] });
      expect(container).toBeEmptyDOMElement();
    });

    it("renders one thumbnail per image with descriptive alt text", () => {
      renderGallery();
      expect(thumbnails().map((img) => img.getAttribute("alt"))).toEqual([
        "Kanban screenshot 1",
        "Kanban screenshot 2",
        "Kanban screenshot 3",
      ]);
    });

    it("features the first image (2×2) on desktop when there are > 2 images", () => {
      const { container } = renderGallery();
      const tiles = container.querySelectorAll(".glass-card");
      expect(tiles[0]).toHaveClass("col-span-2", "row-span-2");
      expect(tiles[1]).not.toHaveClass("col-span-2");
    });

    it("does not feature the first image on mobile layouts", () => {
      const { container } = renderGallery({ isMobile: true });
      expect(container.querySelector(".glass-card")).not.toHaveClass(
        "col-span-2"
      );
      expect(
        container.querySelector(".aspect-\\[9\\/16\\]")
      ).toBeInTheDocument();
    });

    it("uses a single column for a single image", () => {
      const { container } = renderGallery({ images: [IMAGES[0] ?? ""] });
      expect(container.firstElementChild).toHaveClass("md:grid-cols-1");
    });

    it("skips rendering an <img> for empty URLs", () => {
      renderGallery({ images: ["", IMAGES[1] ?? ""] });
      expect(thumbnails()).toHaveLength(1);
    });

    it("keeps the lightbox closed initially", () => {
      renderGallery();
      expect(
        screen.queryByRole("button", { name: "Close lightbox" })
      ).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe("");
    });
  });

  describe("lightbox", () => {
    it("opens on the clicked image with a position counter", async () => {
      const { user } = renderGallery();
      await openAt(user, 1);

      expect(counter()).toHaveTextContent("02 / 03");
      expect(lightboxImage()).toHaveAttribute("src", IMAGES[1]);
    });

    it("locks page scrolling while open and restores it on close", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);
      expect(document.body.style.overflow).toBe("hidden");

      await user.click(screen.getByRole("button", { name: "Close lightbox" }));
      await waitFor(() => expect(counter()).not.toBeInTheDocument());
      expect(document.body.style.overflow).toBe("");
    });

    it("navigates forward and wraps from the last to the first image", async () => {
      const { user } = renderGallery();
      await openAt(user, 1);
      const next = screen.getByRole("button", { name: "Next screenshot" });

      await user.click(next);
      await waitFor(() => expect(counter()).toHaveTextContent("03 / 03"));

      await user.click(next);
      await waitFor(() => expect(counter()).toHaveTextContent("01 / 03"));
    });

    it("navigates backward and wraps from the first to the last image", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);

      await user.click(
        screen.getByRole("button", { name: "Previous screenshot" })
      );
      await waitFor(() => expect(counter()).toHaveTextContent("03 / 03"));
    });

    it("supports keyboard navigation: → next, ← previous, Esc close", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);

      await user.keyboard("{ArrowRight}");
      await waitFor(() => expect(counter()).toHaveTextContent("02 / 03"));

      await user.keyboard("{ArrowLeft}");
      await waitFor(() => expect(counter()).toHaveTextContent("01 / 03"));

      await user.keyboard("{Escape}");
      await waitFor(() => expect(counter()).not.toBeInTheDocument());
    });

    it("ignores arrow keys while closed", async () => {
      const { user } = renderGallery();
      await user.keyboard("{ArrowRight}{Escape}");
      expect(counter()).not.toBeInTheDocument();
    });

    it("hides prev/next controls when there is only one image", async () => {
      const { user } = renderGallery({ images: [IMAGES[0] ?? ""] });
      await openAt(user, 0);

      expect(
        screen.queryByRole("button", { name: "Next screenshot" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Previous screenshot" })
      ).not.toBeInTheDocument();
      expect(counter()).toHaveTextContent("01 / 01");
    });

    it("closes when the backdrop is clicked", async () => {
      const { user, container } = renderGallery();
      await openAt(user, 0);

      const backdrop = container.ownerDocument.querySelector(".fixed.inset-0");
      if (!backdrop) throw new Error("backdrop not found");
      await user.click(backdrop);

      await waitFor(() => expect(counter()).not.toBeInTheDocument());
    });

    it("stays open when the image itself is clicked", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);

      const image = lightboxImage();
      if (!image) throw new Error("lightbox image not found");
      await user.click(image);

      expect(counter()).toHaveTextContent("01 / 03");
    });

    it("rotates the image (mobile helper) without closing", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);
      const stage = screen
        .getByRole("button", { name: "Close lightbox" })
        .closest<HTMLElement>(".pointer-events-none.absolute.top-1\\/2");
      expect(stage?.style.transform).toContain("rotate(0deg)");

      await user.click(screen.getByRole("button", { name: "Rotate image" }));

      expect(stage?.style.transform).toContain("rotate(90deg)");
      expect(counter()).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Rotate image" }));
      expect(stage?.style.transform).toContain("rotate(0deg)");
    });

    it("resets rotation when the lightbox is reopened", async () => {
      const { user } = renderGallery();
      await openAt(user, 0);
      await user.click(screen.getByRole("button", { name: "Rotate image" }));
      await user.click(screen.getByRole("button", { name: "Close lightbox" }));
      await waitFor(() => expect(counter()).not.toBeInTheDocument());

      await openAt(user, 0);
      const stage = screen
        .getByRole("button", { name: "Close lightbox" })
        .closest<HTMLElement>(".pointer-events-none.absolute.top-1\\/2");
      expect(stage?.style.transform).toContain("rotate(0deg)");
    });

    it("colors the counter badge with the accent color", async () => {
      const { user } = renderGallery({ accentColor: "rgb(1, 2, 3)" });
      await openAt(user, 0);
      expect(counter()).toHaveStyle({ backgroundColor: "rgb(1, 2, 3)" });
    });

    it("uses object-contain for mobile screenshots", async () => {
      const { user } = renderGallery({ isMobile: true });
      await openAt(user, 0);
      expect(lightboxImage()).toHaveClass("object-contain");
    });

    it("exposes only labelled buttons in the lightbox", async () => {
      const { user, container } = renderGallery();
      await openAt(user, 0);
      const overlay =
        container.ownerDocument.querySelector<HTMLElement>(".fixed.inset-0");
      if (!overlay) throw new Error("overlay not found");
      for (const button of within(overlay).getAllByRole("button")) {
        expect(button).toHaveAccessibleName();
      }
    });
  });

  it("releases the scroll lock when unmounted while open", async () => {
    const { user, unmount } = renderGallery();
    await openAt(user, 0);
    unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
