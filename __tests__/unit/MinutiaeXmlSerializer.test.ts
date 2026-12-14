/**
 * @file Unit tests for the MinutiaeXmlSerializer utility.
 * Validates the polymorphic serialization of fingerprint minutiae points into
 * ANSI/NIST-ITL 1-2011 compliant Type-9 PackageMinutiaeRecord XML elements.
 */

import "jest";
import {
    deserializeExpertRecordFromXml,
    deserializeType9AnsiRecordXml,
    serializeToType9AnsiRecordXml,
} from "../../src/lib/ansi-nist-itl/MinutiaeXmlSerializer";
import { Minutia } from "../../src/lib/ansi-nist-itl/Minutia";
import { CoreMinutia } from "../../src/lib/ansi-nist-itl/CoreMinutia";
import { DeltaMinutia } from "../../src/lib/ansi-nist-itl/DeltaMinutia";
import { MinutiaType } from "../../src/lib/ansi-nist-itl/InterpolMinutiaeTypes";
import { MinutiaBase } from "../../src/lib/ansi-nist-itl/MinutiaBase";
import {
    ExpertMetadata,
    VerificationHistoryEntry,
} from "../../src/lib/types/expert-metadata";

const CoreLocationTag = "<biom:FingerprintPatternCoreLocation>";
const DeltaLocationTag = "<biom:FingerprintPatternDeltaLocation>";
const SAMPLE_ANALYSIS_DATE = "2026-12-14";

/**
 * Test suite focusing on the black-box validation of the XML serialization pipeline.
 * Ensures structural integrity, precise field assignment, and compliance with biometric data boundaries.
 */
describe("MinutiaeXmlSerializer - serializeToType9AnsiRecordXml", () => {
    /**
     * Standard mock Information Designation Character (IDC) used across test records.
     */
    const MOCK_IDC = 7;

    /**
     * @test Structural compliance for boundary edge case of zero inputs.
     */
    it("should generate a valid base Type-9 XML structure when the minutiae array is empty", () => {
        // Arrange
        const emptyList: MinutiaBase[] = [];

        // Act
        const xmlResult = serializeToType9AnsiRecordXml(emptyList, MOCK_IDC);

        // Assert
        expect(xmlResult).toContain("<itl:PackageMinutiaeRecord>");
        expect(xmlResult).toContain(
            "<biom:RecordCategoryCode>9</biom:RecordCategoryCode>"
        );
        expect(xmlResult).toContain(
            `<nc:IdentificationID>${MOCK_IDC}</nc:IdentificationID>`
        );
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>0</biom:MinutiaeQuantity>"
        );
        expect(xmlResult).not.toContain("<biom:INCITSMinutia>");
        expect(xmlResult).not.toContain(CoreLocationTag);
        expect(xmlResult).not.toContain(DeltaLocationTag);
    });

    /**
     * @test Schema validation for standard INCITS minutiae definitions (Field 09.137).
     */
    it("should correctly serialize standard INCITS minutiae and reflect accurate quantity", () => {
        // Arrange
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 0);
        const m2 = new Minutia(
            150,
            250,
            90,
            2,
            MinutiaType.RidgeBifurcation,
            0
        );

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m1, m2], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>2</biom:MinutiaeQuantity>"
        );

        // Verifiy 1st minutia
        expect(xmlResult).toContain(
            "<nc:IdentificationID>1</nc:IdentificationID>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>100</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>200</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>45</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            `<biom:INCITSMinutiaCategoryCode>${MinutiaType.RidgeEnding}</biom:INCITSMinutiaCategoryCode>`
        );

        // Verifiy 2nd minutia
        expect(xmlResult).toContain(
            "<nc:IdentificationID>2</nc:IdentificationID>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>150</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>250</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>90</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            `<biom:INCITSMinutiaCategoryCode>${MinutiaType.RidgeBifurcation}</biom:INCITSMinutiaCategoryCode>`
        );
    });

    /**
     * @test Schema validation for Core coordinate points (Field 09.139).
     */
    it("should correctly serialize Core locations", () => {
        // Arrange
        const core = new CoreMinutia(500, 600, 120);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([core], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(CoreLocationTag);
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>500</biom:PositionHorizontalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:PositionVerticalCoordinateValue>600</biom:PositionVerticalCoordinateValue>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>120</biom:ImageLocationThetaAngleMeasure>"
        );
    });

    /**
     * @test Verification of single-angle default behavior for Delta structures (Field 09.140).
     */
    it("should serialize Delta location with only the primary angle when secondary angles are missing", () => {
        // Arrange
        const delta = new DeltaMinutia(800, 900, 30);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([delta], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(DeltaLocationTag);
        expect(xmlResult).toContain(
            "<biom:PositionHorizontalCoordinateValue>800</biom:PositionHorizontalCoordinateValue>"
        );
        // Assert that exactly one angle tag is present
        const angleTagCount = (
            xmlResult.match(
                /<biom:ImageLocationThetaAngleMeasure>30<\/biom:ImageLocationThetaAngleMeasure>/g
            ) || []
        ).length;
        expect(angleTagCount).toBe(1);
    });

    /**
     * @test Evaluation of conditional multi-angle data injection for standard up-to-three-angle Delta blocks.
     */
    it("should dynamically serialize Delta location with multiple angles (secondary and tertiary)", () => {
        // Arrange
        const delta = new DeltaMinutia(850, 950, 30);
        delta.secondAngle = 75;
        delta.thirdAngle = 150;

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([delta], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(DeltaLocationTag);
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>30</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>75</biom:ImageLocationThetaAngleMeasure>"
        );
        expect(xmlResult).toContain(
            "<biom:ImageLocationThetaAngleMeasure>150</biom:ImageLocationThetaAngleMeasure>"
        );
    });

    /**
     * @test Output layout validation ensuring strings are line-broken for optimal downstream parsing readability.
     */
    it("should separate multiple elements with newlines for human-readable formatting", () => {
        // Arrange
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 0);
        const m2 = new Minutia(
            150,
            250,
            90,
            2,
            MinutiaType.RidgeBifurcation,
            0
        );

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m1, m2], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "</biom:INCITSMinutia>\n      <biom:INCITSMinutia>"
        );
    });

    /**
     * @test Polymorphic collection routing. Confirms the array filters divide and process
     * distinct subclasses accurately even when merged inside a single input array.
     */
    it("should correctly handle a mixed array containing all minutiae classes simultaneously", () => {
        // Arrange
        const m = new Minutia(100, 100, 10, 1, MinutiaType.RidgeEnding, 0);
        const c = new CoreMinutia(200, 200, 20);
        const d = new DeltaMinutia(300, 300, 30);

        // Act
        const xmlResult = serializeToType9AnsiRecordXml([m, c, d], MOCK_IDC);

        // Assert
        expect(xmlResult).toContain(
            "<biom:MinutiaeQuantity>1</biom:MinutiaeQuantity>"
        );
        expect(xmlResult).toContain("<biom:INCITSMinutia>");
        expect(xmlResult).toContain(CoreLocationTag);
        expect(xmlResult).toContain(DeltaLocationTag);
    });

    it("should serialize expert metadata and verification history into Type-9 XML", () => {
        const minutia = new Minutia(
            120,
            240,
            45,
            1,
            MinutiaType.RidgeEnding,
            80
        );
        const metadata: ExpertMetadata = {
            expertName: 'Dr. Jan Kowalski & "Lab-1" <Forensics>',
            analysisDate: SAMPLE_ANALYSIS_DATE,
            confidenceLevel: 5,
            note: "Clear ridge ending; verified at 500 DPI & high contrast.",
        };
        const verificationHistory: VerificationHistoryEntry[] = [
            {
                id: "ver-001",
                verifiedAt: "2026-12-14T22:15:00.000Z",
                expertName: "Dr. Jan Kowalski",
                analysisDate: SAMPLE_ANALYSIS_DATE,
                confidenceLevel: 4,
                note: "Initial review",
            },
            {
                id: "ver-002",
                verifiedAt: "2026-12-14T22:30:00.000Z",
                expertName: "Dr. Anna Nowak",
                analysisDate: SAMPLE_ANALYSIS_DATE,
                confidenceLevel: 5,
                note: "Second-pair verification confirmed",
            },
        ];

        const xmlResult = serializeToType9AnsiRecordXml([minutia], MOCK_IDC, {
            metadata,
            verificationHistory,
        });

        expect(xmlResult).toContain("<biom:ExpertMetadata>");
        expect(xmlResult).toContain(
            "<biom:ExpertIdentifier>Dr. Jan Kowalski &amp; &quot;Lab-1&quot; &lt;Forensics&gt;</biom:ExpertIdentifier>"
        );
        expect(xmlResult).toContain(
            "<biom:AnalysisDate>2026-12-14</biom:AnalysisDate>"
        );
        expect(xmlResult).toContain(
            "<biom:ConfidenceLevel>5</biom:ConfidenceLevel>"
        );
        expect(xmlResult).toContain(
            "<biom:ExpertNote>Clear ridge ending; verified at 500 DPI &amp; high contrast.</biom:ExpertNote>"
        );
        expect(xmlResult).toContain("<biom:VerificationHistory>");
        expect(xmlResult).toContain(
            "<biom:VerificationID>ver-001</biom:VerificationID>"
        );
        expect(xmlResult).toContain(
            "<biom:VerificationID>ver-002</biom:VerificationID>"
        );
    });

    it("should round-trip serialize and deserialize Type-9 XML with expert metadata and history", () => {
        const m1 = new Minutia(
            110,
            220,
            35,
            1,
            MinutiaType.RidgeBifurcation,
            90
        );
        const core = new CoreMinutia(300, 400, 60);
        const delta = new DeltaMinutia(500, 600, 15, 75, 135);
        const metadata: ExpertMetadata = {
            expertName: "EXP-104 / A. Zielinski",
            analysisDate: "2026-11-05",
            confidenceLevel: 4,
            note: "Special chars: <alpha> & 'beta' \"gamma\"",
        };
        const verificationHistory: VerificationHistoryEntry[] = [
            {
                id: "hist-1",
                verifiedAt: "2026-11-05T10:00:00.000Z",
                expertName: "EXP-104 / A. Zielinski",
                analysisDate: "2026-11-05",
                confidenceLevel: 4,
                note: "Verified against reference print",
            },
        ];

        const xml = serializeToType9AnsiRecordXml([m1, core, delta], MOCK_IDC, {
            metadata,
            verificationHistory,
        });
        const parsed = deserializeType9AnsiRecordXml(xml);

        expect(parsed.idc).toBe(MOCK_IDC);
        expect(parsed.minutiae).toHaveLength(1);
        expect(parsed.minutiae[0]).toEqual({
            id: 1,
            x: 110,
            y: 220,
            angle: 35,
            type: MinutiaType.RidgeBifurcation,
            quality: 90,
        });
        expect(parsed.cores).toEqual([{ x: 300, y: 400, angle: 60 }]);
        expect(parsed.deltas).toEqual([
            { x: 500, y: 600, angle: 15, secondAngle: 75, thirdAngle: 135 },
        ]);
        expect(parsed.expertMetadata).toEqual(metadata);
        expect(parsed.verificationHistory).toEqual(verificationHistory);
    });

    it("should preserve backward compatibility when deserializing legacy XML without expert metadata", () => {
        const m1 = new Minutia(100, 200, 45, 1, MinutiaType.RidgeEnding, 0);
        const legacyXml = serializeToType9AnsiRecordXml([m1], MOCK_IDC);

        expect(legacyXml).not.toContain("<biom:ExpertMetadata>");
        expect(legacyXml).not.toContain("<biom:VerificationHistory>");

        const parsedRecord = deserializeType9AnsiRecordXml(legacyXml);
        expect(parsedRecord.idc).toBe(MOCK_IDC);
        expect(parsedRecord.minutiae).toHaveLength(1);
        expect(parsedRecord.expertMetadata).toBeUndefined();
        expect(parsedRecord.verificationHistory).toEqual([]);

        const expertOnly = deserializeExpertRecordFromXml(legacyXml);
        expect(expertOnly).toBeNull();
    });

    it("should deserialize expert metadata embedded in a full ANSI/NIST XML package", () => {
        const fullPackageXml = `<?xml version="1.0" encoding="UTF-8"?>
<itl:NISTBiometricInformationExchangePackage
    xmlns:itl="http://biometrics.nist.gov/standard/2011"
    xmlns:biom="http://niem.gov/niem/biometrics/1.0"
    xmlns:nc="http://niem.gov/niem/niem-core/2.0">
    <itl:PackageMinutiaeRecord>
        <biom:RecordCategoryCode>9</biom:RecordCategoryCode>
        <biom:ImageReferenceIdentification>
            <nc:IdentificationID>3</nc:IdentificationID>
        </biom:ImageReferenceIdentification>
        <biom:ExpertMetadata>
            <biom:ExpertIdentifier>M. Wisniewski</biom:ExpertIdentifier>
            <biom:AnalysisDate>2026-10-20</biom:AnalysisDate>
            <biom:ConfidenceLevel>2</biom:ConfidenceLevel>
            <biom:ExpertNote>Partial smudged latent print</biom:ExpertNote>
        </biom:ExpertMetadata>
    </itl:PackageMinutiaeRecord>
</itl:NISTBiometricInformationExchangePackage>`;

        const expertRecord = deserializeExpertRecordFromXml(fullPackageXml);
        expect(expertRecord).not.toBeNull();
        expect(expertRecord?.metadata).toEqual({
            expertName: "M. Wisniewski",
            analysisDate: "2026-10-20",
            confidenceLevel: 2,
            note: "Partial smudged latent print",
        });
        expect(expertRecord?.verificationHistory).toEqual([]);
    });
});
