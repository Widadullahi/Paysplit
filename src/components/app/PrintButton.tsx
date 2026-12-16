"use client";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";
export function PrintButton() { return <Button variant="ghost" onClick={() => window.print()} className="no-print"><Download size={16} />Download PDF</Button>; }
