import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LineagePanel } from "@/components/lineage/lineage-panel";
import { LineagePractice } from "@/components/lineage/lineage-practice";
import { fetchCall, jsonResponse, mockFetch, router } from "../helpers/browser";
import { testChart } from "../helpers/lineage";

const setup = () => {
  const fetchMock = mockFetch();
  const user = userEvent.setup();
  render(<LineagePractice subjectId="s1" chart={testChart()} initialStats={{}} />);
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

  it("blanks names, marks a typed answer and saves it", async () => {
    // Keeps the draw order fixed.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { fetchMock, user } = setup();

    await user.click(button("Fill the chart"));
    await user.click(button("All 5"));
    expect(screen.queryByText("Ana Ray")).not.toBeInTheDocument();
    expect(screen.queryByText("A side note")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Name"), "ana ray{Enter}");

    expect(screen.getByText("1 of 5 answered, 1 correct")).toBeInTheDocument();
    expect(screen.getByText("Ana Ray")).toBeInTheDocument();
    expect(screen.getByText("1 of 12 facts known")).toBeInTheDocument();
    expect(fetchCall(fetchMock)).toEqual({
      url: "/api/subjects/s1/lineage/progress",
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
    render(<LineagePractice subjectId="s1" chart={testChart()} initialStats={{}} />);

    await user.click(button("Style origins"));
    await user.click(button("I don't know"));

    expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved");
  });
});

describe("LineagePanel", () => {
  it("uploads the chosen file and reloads", async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    render(<LineagePanel subjectId="s1" hasChart={false} canEdit />);

    await user.upload(
      screen.getByLabelText("Add a chart file"),
      new File(['{"a":1}'], "chart.json", { type: "application/json" })
    );

    expect(fetchCall(fetchMock)).toEqual({
      url: "/api/subjects/s1/lineage",
      method: "PUT",
      body: { a: 1 },
    });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("only offers practice to someone who cannot edit", () => {
    render(<LineagePanel subjectId="s1" hasChart canEdit={false} />);

    expect(screen.getByRole("link", { name: "Practice lineage" })).toHaveAttribute(
      "href",
      "/subjects/s1/lineage"
    );
    expect(screen.queryByLabelText("Replace the chart file")).not.toBeInTheDocument();
  });
});
