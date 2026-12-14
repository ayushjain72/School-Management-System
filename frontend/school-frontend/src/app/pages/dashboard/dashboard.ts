import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ApiService } from '../../services/api';

@Component({
  selector: 'app-dashboard',
  imports: [],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  cards: { title: string; value: string | number; color: string }[] = [];

  constructor(private api: ApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.api.get('/dashboard').subscribe((d) => {
      this.cards = [
        { title: 'Total Students', value: d.students, color: '#4f46e5' },
        { title: 'Total Teachers', value: d.teachers, color: '#059669' },
        { title: 'Present Today', value: d.presentToday, color: '#d97706' },
        { title: 'Fees Pending', value: '₹' + Number(d.feesPending).toLocaleString('en-IN'), color: '#dc2626' },
      ];
      this.cdr.markForCheck();
    });
  }
}
