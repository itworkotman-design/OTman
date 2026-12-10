import { describe, expect, it } from "vitest";

import { contactFromTextFields, matchName, nameWords, plainText, suggestItems } from "./match";

describe("nameWords", () => {
  it("drops case, accents and punctuation", () => {
    expect(nameWords("Jānis  Lagzdiņš")).toEqual(["janis", "lagzdins"]);
    expect(nameWords("Bygg-service Vaicuss AS")).toEqual(["bygg", "service", "vaicuss", "as"]);
  });
});

describe("matchName", () => {
  it("is exact for the same words in any order", () => {
    expect(matchName("Arnis Pleskovskis", "arnis pleskovskis")).toBe("exact");
    expect(matchName("Pleskovskis Arnis", "Arnis Pleskovskis")).toBe("exact");
    expect(matchName("Jānis Lagzdiņš", "Janis Lagzdins")).toBe("exact");
  });

  it("is close when the shorter name's words are all in the longer one", () => {
    expect(matchName("Elizabete Macoha", "Elizabete Lenora Macoha")).toBe("close");
    expect(matchName("Eduardo", "Eduardo Carlos Lazo")).toBe("close");
  });

  it("doesn't match on a short single word or on different people", () => {
    expect(matchName("Ola", "Ola Nordmann")).toBeNull();
    expect(matchName("Janis Arsenikovs", "Jānis Lagzdiņš")).toBeNull();
    expect(matchName("", "Arnis")).toBeNull();
  });
});

describe("suggestItems", () => {
  it("lists exact matches first", () => {
    const items = [
      { id: "1", name: "Arnis Pleskovskis contract" },
      { id: "2", name: "Arnis Pleskovskis" },
      { id: "3", name: "Davis Lozinko" },
    ];
    expect(suggestItems("Arnis Pleskovskis", items).map((i) => [i.id, i.match])).toEqual([
      ["2", "exact"],
      ["1", "close"],
    ]);
  });
});

describe("contact from text fields", () => {
  it("reads editor HTML", () => {
    expect(plainText('<p><span style="color: rgb(21, 21, 21);">Fødselsnummer</span></p>')).toBe("Fødselsnummer");
    expect(plainText("<p>a&nbsp;b &amp; c</p>")).toBe("a b & c");
  });

  it("finds the email and the fødselsnummer by label", () => {
    const fields = [
      { label: "<p>Email</p>", value: "<p>ola@example.no</p>" },
      { label: '<p><span style="color: rgb(21, 21, 21);">Fødselsnummer</span></p>', value: "010190 10046" },
      { label: "Car numbers", value: "AB 12345" },
    ];
    expect(contactFromTextFields(fields)).toEqual({ email: "ola@example.no", nationalId: "01019010046" });
  });

  it("skips empty values and unknown labels", () => {
    expect(contactFromTextFields([{ label: "<p>Email</p>", value: "<p></p>" }, { label: "Notes", value: "x" }])).toEqual({ email: null, nationalId: null });
    expect(contactFromTextFields([{ label: "E-post", value: "a@b.no" }, { label: "Personnummer", value: "01019010046" }])).toEqual({
      email: "a@b.no",
      nationalId: "01019010046",
    });
  });
});
