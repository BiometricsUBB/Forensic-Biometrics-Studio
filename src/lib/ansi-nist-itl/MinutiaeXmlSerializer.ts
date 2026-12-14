/**
 * @file XML serialization and deserialization utilities for fingerprint minutiae data
 * conforming to the "ANSI/NIST-ITL 1-2011: UPDATE 2015" standard
 * (specifically Type-9 PackageMinutiaeRecord) with optional forensic expert metadata
 * and verification history extensions.
 */

import {
    ExpertMetadata,
    TraceExpertRecord,
    VerificationHistoryEntry,
} from "@/lib/types/expert-metadata";
import {
    createDefaultExpertMetadata,
    isValidIsoDateString,
    normalizeConfidenceLevel,
    normalizeVerificationHistoryEntry,
} from "@/lib/stores/ExpertMetadata/expertMetadata.logic";
import { DeltaMinutia } from "./DeltaMinutia";
import { CoreMinutia } from "./CoreMinutia";
import { Minutia } from "./Minutia";
import { MINUTIA_CLASS, MinutiaBase } from "./MinutiaBase";
import {
    DeserializedType9Record,
    InterpolCoreMinutiaType,
    InterpolDeltaMinutiaType,
    InterpolMinutiaType,
    MinutiaType,
    Type9RecordExpertExtension,
} from "./InterpolMinutiaeTypes";

const ANSI_NIST_NS_ATTRS =
    'xmlns:itl="http://biometrics.nist.gov/standard/2011" xmlns:biom="http://niem.gov/niem/biometrics/1.0" xmlns:nc="http://niem.gov/niem/niem-core/2.0"';

/**
 * Escapes special XML characters to guarantee well-formed output.
 */
export function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

/**
 * Serializes a standard minutia point into an ANSI/NIST-ITL `<biom:INCITSMinutia>` structure.
 * Matches standard fields for fingerprint ridge endings, bifurcations, or unspecified types.
 *
 * @param otherMinutia - The source standard minutia instance containing position, type, and quality.
 * @returns Formatted XML segment representing a single INCITS minutia node.
 */
function serializeStandardMinutia(otherMinutia: Minutia): string {
    return `      <biom:INCITSMinutia>
        <biom:MinutiaIdentification>
          <nc:IdentificationID>${otherMinutia.id}</nc:IdentificationID>
        </biom:MinutiaIdentification>
        <biom:INCITSMinutiaLocation>
          <biom:PositionHorizontalCoordinateValue>${otherMinutia.x}</biom:PositionHorizontalCoordinateValue>
          <biom:PositionVerticalCoordinateValue>${otherMinutia.y}</biom:PositionVerticalCoordinateValue>
          <biom:ImageLocationThetaAngleMeasure>${otherMinutia.angle}</biom:ImageLocationThetaAngleMeasure>
        </biom:INCITSMinutiaLocation>
        <biom:INCITSMinutiaCategoryCode>${otherMinutia.type}</biom:INCITSMinutiaCategoryCode>
        <biom:MinutiaQualityValue>${otherMinutia.quality}</biom:MinutiaQualityValue>
      </biom:INCITSMinutia>`;
}

/**
 * Serializes a core point location into an ANSI/NIST-ITL `<biom:FingerprintPatternCoreLocation>` structure.
 * Corresponds to biometric Field 09.139 (CORE).
 *
 * @param coreMinutia - The source core point instance containing coordinate positions and orientation angle.
 * @returns Formatted XML segment representing a single core location node.
 */
function serializeCoreLocation(coreMinutia: CoreMinutia): string {
    return `<biom:FingerprintPatternCoreLocation>
      <biom:PositionHorizontalCoordinateValue>${coreMinutia.x}</biom:PositionHorizontalCoordinateValue>
      <biom:PositionVerticalCoordinateValue>${coreMinutia.y}</biom:PositionVerticalCoordinateValue>
      <biom:ImageLocationThetaAngleMeasure>${coreMinutia.angle}</biom:ImageLocationThetaAngleMeasure>
    </biom:FingerprintPatternCoreLocation>`;
}

/**
 * Serializes a delta point location into an ANSI/NIST-ITL `<biom:FingerprintPatternDeltaLocation>` structure.
 * Dynamically handles up to three standardized orientation angles (Field 09.140 / 09.141).
 *
 * @param deltaMinutia - The source delta point instance supporting primary, secondary, and tertiary angles.
 * @returns Formatted XML segment representing a single delta location node.
 */
function serializeDeltaLocation(deltaMinutia: DeltaMinutia): string {
    let anglesXml = `      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.angle}</biom:ImageLocationThetaAngleMeasure>`;

    if (deltaMinutia.secondAngle !== undefined) {
        anglesXml += `\n      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.secondAngle}</biom:ImageLocationThetaAngleMeasure>`;
    }
    if (deltaMinutia.thirdAngle !== undefined) {
        anglesXml += `\n      <biom:ImageLocationThetaAngleMeasure>${deltaMinutia.thirdAngle}</biom:ImageLocationThetaAngleMeasure>`;
    }

    return `    <biom:FingerprintPatternDeltaLocation>
      <biom:PositionHorizontalCoordinateValue>${deltaMinutia.x}</biom:PositionHorizontalCoordinateValue>
      <biom:PositionVerticalCoordinateValue>${deltaMinutia.y}</biom:PositionVerticalCoordinateValue>
${anglesXml}
    </biom:FingerprintPatternDeltaLocation>`;
}

/**
 * Serializes forensic expert metadata into a `<biom:ExpertMetadata>` XML block.
 */
export function serializeExpertMetadataXml(metadata: ExpertMetadata): string {
    const safeConfidence = normalizeConfidenceLevel(metadata.confidenceLevel);
    return `    <biom:ExpertMetadata>
      <biom:ExpertIdentifier>${escapeXml(metadata.expertName)}</biom:ExpertIdentifier>
      <biom:AnalysisDate>${escapeXml(metadata.analysisDate)}</biom:AnalysisDate>
      <biom:ConfidenceLevel>${safeConfidence}</biom:ConfidenceLevel>
      <biom:ExpertNote>${escapeXml(metadata.note)}</biom:ExpertNote>
    </biom:ExpertMetadata>`;
}

/**
 * Serializes an array of verification history snapshots into a `<biom:VerificationHistory>` XML block.
 * Returns an empty string when there are no history entries.
 */
export function serializeVerificationHistoryXml(
    history: VerificationHistoryEntry[]
): string {
    if (history.length === 0) {
        return "";
    }

    const entriesXml = history
        .map(entry => {
            const safeConfidence = normalizeConfidenceLevel(
                entry.confidenceLevel
            );
            return `      <biom:VerificationEntry>
        <biom:VerificationID>${escapeXml(entry.id)}</biom:VerificationID>
        <biom:VerificationTimestamp>${escapeXml(entry.verifiedAt)}</biom:VerificationTimestamp>
        <biom:ExpertIdentifier>${escapeXml(entry.expertName)}</biom:ExpertIdentifier>
        <biom:AnalysisDate>${escapeXml(entry.analysisDate)}</biom:AnalysisDate>
        <biom:ConfidenceLevel>${safeConfidence}</biom:ConfidenceLevel>
        <biom:ExpertNote>${escapeXml(entry.note)}</biom:ExpertNote>
      </biom:VerificationEntry>`;
        })
        .join("\n");

    return `    <biom:VerificationHistory>
${entriesXml}
    </biom:VerificationHistory>`;
}

/**
 * Serializes optional expert metadata and verification history sections into XML fragments.
 */
export function serializeExpertRecordXml(
    expertRecord?: Type9RecordExpertExtension
): string {
    if (!expertRecord) {
        return "";
    }

    const sections: string[] = [];
    if (expertRecord.metadata) {
        sections.push(serializeExpertMetadataXml(expertRecord.metadata));
    }
    if (
        expertRecord.verificationHistory &&
        expertRecord.verificationHistory.length > 0
    ) {
        sections.push(
            serializeVerificationHistoryXml(expertRecord.verificationHistory)
        );
    }

    return sections.join("\n");
}

/**
 * Generates a complete Type-9 PackageMinutiaeRecord XML block from an array of polymorphic minutiae.
 * Automatically filters and groups minutiae into standard INCITS, Core, and Delta representations,
 * and optionally embeds forensic expert metadata and verification history.
 *
 * @param minutiae - Array of fingerprint minutiae points extending {@link MinutiaBase}.
 * @param idc - Information Designation Character ID to link with the logical record (Field 09.002).
 * @param expertRecord - Optional expert metadata and verification history extension.
 * @returns A formatted XML string containing the Type-9 package record structure.
 */
export function serializeToType9AnsiRecordXml(
    minutiae: MinutiaBase[],
    idc: number,
    expertRecord?: Type9RecordExpertExtension
): string {
    const otherMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.OTHER
    ) as Minutia[];
    const coreMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.CORE
    ) as CoreMinutia[];
    const deltaMinutiae = minutiae.filter(
        m => m.minutiaClass === MINUTIA_CLASS.DELTA
    ) as DeltaMinutia[];

    // Map sub-components to formatted strings with clean line breaks
    const otherXml = otherMinutiae
        .map(m => serializeStandardMinutia(m))
        .join("\n");
    const coreXml = coreMinutiae.map(m => serializeCoreLocation(m)).join("\n");
    const deltaXml = deltaMinutiae
        .map(m => serializeDeltaLocation(m))
        .join("\n");
    const expertXml = serializeExpertRecordXml(expertRecord);

    return `<itl:PackageMinutiaeRecord>
    <biom:RecordCategoryCode>9</biom:RecordCategoryCode>
    <biom:ImageReferenceIdentification>
      <nc:IdentificationID>${idc}</nc:IdentificationID>
    </biom:ImageReferenceIdentification>
    <biom:MinutiaeImpressionCaptureCategoryCode>4</biom:MinutiaeImpressionCaptureCategoryCode>
    <biom:MinutiaeFormatNISTStandardIndicator>false</biom:MinutiaeFormatNISTStandardIndicator>
    <biom:INCITSMinutiae>
      <biom:MinutiaeQuantity>${otherMinutiae.length}</biom:MinutiaeQuantity>${otherXml ? `\n${otherXml}` : ""}
    </biom:INCITSMinutiae>
    ${coreXml ? `${coreXml}` : ""}${deltaXml ? `\n${deltaXml}` : ""}${expertXml ? `\n${expertXml}` : ""}
  </itl:PackageMinutiaeRecord>`;
}

/**
 * Parses an XML string into a DOM Document, automatically wrapping standalone
 * ANSI/NIST XML fragments that omit top-level namespace declarations.
 */
function parseXmlDocument(xml: string): Document {
    const parser = new DOMParser();
    const initialDoc = parser.parseFromString(xml, "text/xml");

    if (!initialDoc.querySelector("parsererror")) {
        return initialDoc;
    }

    // Retry by wrapping fragment XML with standard ANSI/NIST namespaces
    const withoutProlog = xml.replace(/^\s*<\?xml[^>]*\?>\s*/i, "");
    const wrappedXml = `<itl:NISTBiometricInformationExchangePackage ${ANSI_NIST_NS_ATTRS}>${withoutProlog}</itl:NISTBiometricInformationExchangePackage>`;
    const wrappedDoc = parser.parseFromString(wrappedXml, "text/xml");

    if (wrappedDoc.querySelector("parsererror")) {
        throw new Error(
            "XML file is corrupt or has an invalid format. Rejected by parser."
        );
    }

    return wrappedDoc;
}

/**
 * Finds descendant elements matching a local tag name regardless of namespace prefix.
 */
function getElementsByLocalName(
    root: Document | Element,
    localName: string
): Element[] {
    const nsMatches = Array.from(root.getElementsByTagNameNS("*", localName));
    if (nsMatches.length > 0) {
        return nsMatches;
    }

    const candidates = [
        localName,
        `biom:${localName}`,
        `nc:${localName}`,
        `itl:${localName}`,
    ];
    for (let i = 0; i < candidates.length; i += 1) {
        // eslint-disable-next-line security/detect-object-injection
        const found = Array.from(root.getElementsByTagName(candidates[i]!));
        if (found.length > 0) {
            return found;
        }
    }

    return [];
}

/**
 * Extracts trimmed text content of the first matching descendant element, or null if absent.
 */
function getElementTextByLocalName(
    root: Document | Element,
    localName: string
): string | null {
    const el = getElementsByLocalName(root, localName)[0];
    return el?.textContent ?? null;
}

/**
 * Deserializes forensic expert metadata and verification history from an ANSI/NIST XML
 * string or parsed DOM Document.
 *
 * Maintains full backward compatibility: returns `null` when neither
 * `<biom:ExpertMetadata>` nor `<biom:VerificationHistory>` is present.
 */
export function deserializeExpertRecordFromXml(
    xmlInput: string | Document
): TraceExpertRecord | null {
    const doc =
        typeof xmlInput === "string" ? parseXmlDocument(xmlInput) : xmlInput;

    const expertMetaNode = getElementsByLocalName(doc, "ExpertMetadata")[0];
    const historyContainer = getElementsByLocalName(
        doc,
        "VerificationHistory"
    )[0];

    if (!expertMetaNode && !historyContainer) {
        return null;
    }

    const defaults = createDefaultExpertMetadata();
    let metadata: ExpertMetadata = defaults;

    if (expertMetaNode) {
        const rawName =
            getElementTextByLocalName(expertMetaNode, "ExpertIdentifier") ?? "";
        const rawDate =
            getElementTextByLocalName(expertMetaNode, "AnalysisDate") ?? "";
        const rawConfidence = getElementTextByLocalName(
            expertMetaNode,
            "ConfidenceLevel"
        );
        const rawNote =
            getElementTextByLocalName(expertMetaNode, "ExpertNote") ?? "";

        metadata = {
            expertName: rawName.trim(),
            analysisDate: isValidIsoDateString(rawDate)
                ? rawDate.trim()
                : defaults.analysisDate,
            confidenceLevel: normalizeConfidenceLevel(
                rawConfidence,
                defaults.confidenceLevel
            ),
            note: rawNote.trim(),
        };
    }

    const entryNodes = historyContainer
        ? getElementsByLocalName(historyContainer, "VerificationEntry")
        : [];

    const verificationHistory = entryNodes
        .map((entryNode, index) =>
            normalizeVerificationHistoryEntry(
                {
                    id:
                        getElementTextByLocalName(
                            entryNode,
                            "VerificationID"
                        ) ?? undefined,
                    verifiedAt:
                        getElementTextByLocalName(
                            entryNode,
                            "VerificationTimestamp"
                        ) ?? undefined,
                    expertName:
                        getElementTextByLocalName(
                            entryNode,
                            "ExpertIdentifier"
                        ) ?? "",
                    analysisDate:
                        getElementTextByLocalName(entryNode, "AnalysisDate") ??
                        "",
                    confidenceLevel: normalizeConfidenceLevel(
                        getElementTextByLocalName(entryNode, "ConfidenceLevel")
                    ),
                    note:
                        getElementTextByLocalName(entryNode, "ExpertNote") ??
                        "",
                },
                index
            )
        )
        .filter((entry): entry is VerificationHistoryEntry => entry !== null);

    return {
        metadata,
        verificationHistory,
    };
}

/**
 * Deserializes a Type-9 PackageMinutiaeRecord XML string (standalone fragment or full package)
 * into structured minutiae, core/delta points, and optional expert metadata + verification history.
 *
 * Fully backward-compatible with legacy XML files that do not include expert metadata sections.
 */
export function deserializeType9AnsiRecordXml(
    xml: string
): DeserializedType9Record {
    const doc = parseXmlDocument(xml);

    const recordNode =
        getElementsByLocalName(doc, "PackageMinutiaeRecord")[0] ??
        doc.documentElement;

    const imageRefNode = getElementsByLocalName(
        recordNode,
        "ImageReferenceIdentification"
    )[0];
    const idcText = imageRefNode
        ? getElementTextByLocalName(imageRefNode, "IdentificationID")
        : null;
    const parsedIdc = idcText ? parseInt(idcText, 10) : 0;
    const idc = Number.isFinite(parsedIdc) ? parsedIdc : 0;

    const minutiae: InterpolMinutiaType[] = getElementsByLocalName(
        recordNode,
        "INCITSMinutia"
    ).map((node, index) => {
        const idText = getElementTextByLocalName(node, "IdentificationID");
        const xText = getElementTextByLocalName(
            node,
            "PositionHorizontalCoordinateValue"
        );
        const yText = getElementTextByLocalName(
            node,
            "PositionVerticalCoordinateValue"
        );
        const angleText = getElementTextByLocalName(
            node,
            "ImageLocationThetaAngleMeasure"
        );
        const typeText = getElementTextByLocalName(
            node,
            "INCITSMinutiaCategoryCode"
        );
        const qualityText = getElementTextByLocalName(
            node,
            "MinutiaQualityValue"
        );

        const parsedType = typeText
            ? parseInt(typeText, 10)
            : MinutiaType.Other;
        const type: MinutiaType =
            parsedType === MinutiaType.RidgeEnding ||
            parsedType === MinutiaType.RidgeBifurcation
                ? parsedType
                : MinutiaType.Other;

        return {
            id: idText ? parseInt(idText, 10) : index + 1,
            x: xText ? parseInt(xText, 10) : 0,
            y: yText ? parseInt(yText, 10) : 0,
            angle: angleText ? parseInt(angleText, 10) : 0,
            type,
            quality: qualityText ? parseInt(qualityText, 10) : 0,
        };
    });

    const cores: InterpolCoreMinutiaType[] = getElementsByLocalName(
        recordNode,
        "FingerprintPatternCoreLocation"
    ).map(node => ({
        x: parseInt(
            getElementTextByLocalName(
                node,
                "PositionHorizontalCoordinateValue"
            ) ?? "0",
            10
        ),
        y: parseInt(
            getElementTextByLocalName(
                node,
                "PositionVerticalCoordinateValue"
            ) ?? "0",
            10
        ),
        angle: parseInt(
            getElementTextByLocalName(node, "ImageLocationThetaAngleMeasure") ??
                "0",
            10
        ),
    }));

    const deltas: InterpolDeltaMinutiaType[] = getElementsByLocalName(
        recordNode,
        "FingerprintPatternDeltaLocation"
    ).map(node => {
        const angleNodes = getElementsByLocalName(
            node,
            "ImageLocationThetaAngleMeasure"
        );
        const primary = angleNodes[0]?.textContent
            ? parseInt(angleNodes[0].textContent, 10)
            : 0;
        const secondary = angleNodes[1]?.textContent
            ? parseInt(angleNodes[1].textContent, 10)
            : undefined;
        const tertiary = angleNodes[2]?.textContent
            ? parseInt(angleNodes[2].textContent, 10)
            : undefined;

        return {
            x: parseInt(
                getElementTextByLocalName(
                    node,
                    "PositionHorizontalCoordinateValue"
                ) ?? "0",
                10
            ),
            y: parseInt(
                getElementTextByLocalName(
                    node,
                    "PositionVerticalCoordinateValue"
                ) ?? "0",
                10
            ),
            angle: primary,
            ...(secondary !== undefined ? { secondAngle: secondary } : {}),
            ...(tertiary !== undefined ? { thirdAngle: tertiary } : {}),
        };
    });

    const expertRecord = deserializeExpertRecordFromXml(doc);
    const hasExpertMetaNode =
        getElementsByLocalName(doc, "ExpertMetadata").length > 0;

    return {
        idc,
        minutiae,
        cores,
        deltas,
        expertMetadata: hasExpertMetaNode ? expertRecord?.metadata : undefined,
        verificationHistory: expertRecord?.verificationHistory ?? [],
    };
}
