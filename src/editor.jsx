import React from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
export default function Editor({ value }) {
  return (
    <div dir="ltr">
      <CodeMirror
        value={value}
        editable={false}
        theme="dark"
        height="300px"
        extensions={[python()]}
      />
    </div>
  );
}
