import glossarySource from "./glossary.json";

export type DictionaryEntry = {
  term: string;
  aliases: string[];
  definition: string;
  category: string;
};

export const dictionary = glossarySource as DictionaryEntry[];
export const dictionaryTermCount = dictionary.length;
export const dictionaryFeaturedTerms = dictionary
  .slice()
  .sort((first, second) => first.term.localeCompare(second.term, "ru"))
  .slice(0, 8);

export const russianAlphabet = [..."АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"];
