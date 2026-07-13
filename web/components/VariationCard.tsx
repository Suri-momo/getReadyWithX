"use client";

type Props = {
  text: string;
  hookPattern: string;
  onChoose: (text: string) => void;
};

export function VariationCard({ text, hookPattern, onChoose }: Props) {
  return (
    <div className="rounded border border-gray-300 p-3 mb-2">
      <div className="text-xs uppercase text-gray-500 mb-1">{hookPattern}</div>
      <div className="mb-2 whitespace-pre-wrap">{text}</div>
      <button className="text-sm bg-black text-white px-3 py-1 rounded" onClick={() => onChoose(text)}>
        Use this
      </button>
    </div>
  );
}
