// This API route reads a CSV file from the drnos-backend/data/csv directory, parses it, and returns the data as JSON.
import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';

export async function GET() {
  try {
//Checks data folder for CSV
    const potentialPaths = [
      path.resolve(process.cwd(), 'drnos-backend/data'),
    ];

    // Check if the directory exists
    const dirPath = potentialPaths.find((p) => fs.existsSync(p));

    //Error if directory does not exist
    if (!dirPath) {
      console.error('CSV Directory not found. Checked:', potentialPaths);
      return NextResponse.json(
        { error: `CSV directory missing. Checked paths like: ${potentialPaths[0]}` },
        { status: 404 }
      );
    }

  // Read the directory and find the first CSV file
    const files = fs.readdirSync(dirPath);
    const csvFile = files.find((f) => f.toLowerCase().endsWith('.csv'));

    //Throw error if no CSV file is found
    if (!csvFile) {
      console.error(`No .csv file found in directory: ${dirPath}`);
      return NextResponse.json(
        { error: `No CSV file found in ${dirPath}` },
        { status: 404 }
      );
    }

    // Read the CSV file and parse it
    const filePath = path.join(dirPath, csvFile);
    const csvText = fs.readFileSync(filePath, 'utf8');
    const parsed = Papa.parse<string[]>(csvText, {
      header: false,
      skipEmptyLines: true,
    });

    // Map the parsed data to a structured format
    const products = parsed.data.map((row: string[], index: number) => {
      const rawPrice = row[8];
      const parsedPrice = rawPrice && rawPrice !== 'PI' ? parseFloat(rawPrice) : 0.00;
      const rawImgTag = row[9] || '';
      const match = rawImgTag.match(/src=%%%(.*?)%%%/);
      const cleanImageUrl = match ? match[1] : null;

      return {
        id: row[0] || `unknown-id-${index}`,
        issue: row[1] || 'Unknown Issue',
        title: row[2] || 'Unknown Title',
        author: row[3] || 'Unknown Author',
        illustrator: row[4] || 'Unknown Illustrator',
        publisher: row[6] || 'Unknown Publisher',
        type: row[5] || 'Unknown Type',
        description: row[7] || 'No description available.',
        price: isNaN(parseFloat(row[8])) ? 0.00 : parseFloat(row[8]),
        coverImage: cleanImageUrl, // Now cleanly outputs just the https://... URL
      };
    });

    // Return the structured product data as JSON
    return NextResponse.json(products);
  } 
  // Catch any errors that occur during the process and return a 500 error response
  catch (error) {
    console.error('API Route Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server failed to process CSV' },
      { status: 500 }
    );
  }
}
