import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LineagePractice } from "@/components/lineage/lineage-practice";
import { fetchCall, jsonResponse, mockFetch } from "../helpers/browser";
import { testChart } from "../helpers/lineage";

const setup = () => {
  const fetchMock = mockFetch();
  const user = userEvent.setup();
  render(<LineagePractice chart={testChart()} initialStats={{}} />);
  return { fetchMock, user };
};

const button = (name: string | RegExp) => screen.getByRole("button", { name });

describe("LineagePractice", () => {
  it("shows who taught a person and whom they taught", async () => {
    const { user } = setup();

    await user.click(button("Cal Ito"));

    expect(screen.getByText("Taught by:").parentElement).toHaveTextContent("Ben Sato");
    expect(screen.getByText("Taught:").parentElement).toHaveTextContent("Dee Öno");
  });

  it("links to an article and credits the picture", async () => {
    const user = userEvent.setup();
    mockFetch();
    render(
      <LineagePractice
        chart={testChart()}
        initialStats={{}}
        references={{
          ana: {
            link: { label: "Ana Ray", site: "Wikipedia", url: "https://example.org/ana" },
            image: {
              src: "/lineage-images/ana.jpg",
              caption: "Ana in 1950",
              credit: "A. Photographer",
              license: "CC0",
              source: "https://example.org/file",
            },
          },
        }}
      />
    );

    await user.click(button("Ana Ray"));
    expect(screen.getByRole("link", { name: "Ana Ray (Wikipedia)" })).toHaveAttribute(
      "href",
      "https://example.org/ana"
    );
    expect(screen.getByRole("img", { name: "Ana in 1950" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A. Photographer, CC0" })).toBeInTheDocument();

    await user.click(button("Ben Sato"));
    expect(screen.getByText(/No outside article found/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("blanks names, marks a typed answer and saves it", async () => {
    // Keeps the draw order fixed.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { fetchMock, user } = setup();

    await user.click(button("Fill the chart"));
    await user.click(button("All 5"));
    expect(screen.queryByText("Ana Ray")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Name"), "ana ray{Enter}");

    expect(screen.getByText("1 of 5 answered, 1 correct")).toBeInTheDocument();
    expect(screen.getByText("Ana Ray")).toBeInTheDocument();
    expect(screen.getByText("1 of 12 facts known")).toBeInTheDocument();
    expect(fetchCall(fetchMock)).toEqual({
      url: "/api/lineage/progress",
      method: "POST",
      body: { key: "person:ana", correct: true },
    });
  });

  it("shows the right answer after a miss on a style", async () => {
    const { fetchMock, user } = setup();

    await user.click(button("Style origins"));
    await user.click(button("I don't know"));

    expect(screen.getByRole("status")).toHaveTextContent(/Not quite\. (Ana Ray|Dee Öno)/);
    expect(fetchCall(fetchMock).body.correct).toBe(false);
  });

  it("builds a path one teacher at a time", async () => {
    const { user } = setup();
    await user.click(button("Trace a path"));
    await user.click(screen.getByRole("checkbox"));

    // Whatever pair was drawn, giving up repeatedly walks to the end.
    while (screen.queryByRole("button", { name: "I don't know" })) {
      await user.click(button("I don't know"));
    }

    expect(screen.getByText("You reached the end of the line.")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(3);
  });

  it("says when an answer could not be saved", async () => {
    const user = userEvent.setup();
    mockFetch(jsonResponse({}, 500));
    render(<LineagePractice chart={testChart()} initialStats={{}} />);

    await user.click(button("Style origins"));
    await user.click(button("I don't know"));

    expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved");
  });
});
