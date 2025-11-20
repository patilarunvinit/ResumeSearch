import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { JOBS } from './jobs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  standalone: true,
  imports: [CommonModule, FormsModule]
})
export class AppComponent {
  title = 'Explore Careers at ReBIT!';
  selectedFile: File | null = null;
  resumeText = '';
  searchText = '';
  matches: any[] = [];
  jobs = JOBS;
  loading = false;
  hasSearched = false; // ✅ Track if user submitted

  pdfjsLib: any;
  isBrowser: boolean;

  STOP_WORDS = ['a', 'an', 'the', 'and', 'or', 'of', 'in', '-', '&', 'it'];

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {
    this.isBrowser = isPlatformBrowser(this.platformId);

    if (this.isBrowser) {
      import('pdfjs-dist').then(pdfjs => {
        this.pdfjsLib = pdfjs;
        (this.pdfjsLib as any).GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      }).catch(err => console.error('Error loading pdfjs-dist:', err));
    }
  }

  triggerFileInput() {
    const fileInput = document.getElementById('fileInput') as HTMLInputElement;
    if (fileInput) fileInput.click();
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      alert('Please upload a PDF file.');
      this.selectedFile = null;
      return;
    }

    this.selectedFile = file;
    this.resumeText = '';
  }

  isResume(text: string): boolean {
    const keywords = ['experience', 'education', 'skills', 'projects', 'certifications'];
    const emailRegex = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
    const phoneRegex = /\+?\d{10,14}/;

    const lowerText = text.toLowerCase();
    const keywordMatches = keywords.filter(word => lowerText.includes(word)).length;
    const emailMatch = emailRegex.test(text);
    const phoneMatch = phoneRegex.test(text);

    return (keywordMatches >= 2) && (emailMatch || phoneMatch);
  }

  async processResume() {
    this.loading = true;
    this.matches = [];
    this.hasSearched = false; // reset before processing

    try {
      let textToSearch = '';

      if (this.selectedFile) {
        if (!this.pdfjsLib) {
          alert('PDF library not loaded.');
          this.loading = false;
          return;
        }

        const pdf = await this.pdfjsLib.getDocument(URL.createObjectURL(this.selectedFile)).promise;
        let finalText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          finalText += textContent.items.map((t: any) => t.str).join(' ') + ' ';
        }
        this.resumeText = finalText;

        if (!this.isResume(this.resumeText)) {
          alert('This does not seem like a resume. Please upload a proper PDF resume.');
          this.loading = false;
          return;
        }

        textToSearch = this.resumeText;

      } else if (this.searchText.trim() !== '') {
        textToSearch = this.searchText.trim();

      } else {
        alert('Please upload a PDF or enter some text.');
        this.loading = false;
        return;
      }

      this.matchJobs(textToSearch);
      this.hasSearched = true; // ✅ mark that user searched

    } catch (err) {
      console.error('Error processing input:', err);
    } finally {
      this.loading = false;

      // Clear inputs if you want, or comment these lines to keep them
      this.selectedFile = null;
      this.resumeText = '';
      this.searchText = '';

      const fileInput = document.getElementById('fileInput') as HTMLInputElement;
      if (fileInput) fileInput.value = '';
    }
  }

  private matchJobs(text: string) {
    const resumeLower = text.toLowerCase();

    this.matches = this.jobs
      .map(job => {
        const titleWords = job.title
          .toLowerCase()
          .split(/[\s\-&]+/)
          .filter(word => word.length > 1 && !this.STOP_WORDS.includes(word));

        const deptWords = job.department
          .toLowerCase()
          .split(/[\s\-&]+/)
          .filter(word => word.length > 1 && !this.STOP_WORDS.includes(word));

        const matchedTitle = titleWords.filter(word => resumeLower.includes(word));
        const matchedDept = deptWords.filter(word => resumeLower.includes(word));
        const totalWords = titleWords.length + deptWords.length;
        const totalMatched = matchedTitle.length + matchedDept.length;
        const matchScore = Math.floor((totalMatched / totalWords) * 100);

        return {
          ...job,
          matchScore,
          reason: totalMatched > 0
            ? `Matched title words: ${matchedTitle.join(', ')} | Matched dept words: ${matchedDept.join(', ')}`
            : 'No relevant keywords found.'
        };
      })
      .filter(job => job.matchScore > 0);
  }
}
