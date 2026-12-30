<?php

namespace App\Http\Requests\Expense;

use Illuminate\Foundation\Http\FormRequest;

class StoreExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title'       => 'required|string|max:255',
            'amount'      => ['required', 'numeric', 'min:0.01', 'max:999999999.99', 'regex:/^\d{1,9}(\.\d{1,2})?$/'],
            'category'    => 'required|in:food,transport,shopping,bills,housing,health,entertainment,other',
            'date'        => 'required|date',
            'description' => 'nullable|string|max:500',
        ];
    }

    public function messages(): array
    {
        return [
            'title.required'    => 'اسم المصروف مطلوب',
            'amount.required'   => 'المبلغ مطلوب',
            'amount.numeric'    => 'المبلغ يجب أن يكون رقماً صحيحاً',
            'amount.min'        => 'المبلغ لازم يكون أكبر من صفر',
            'amount.max'        => 'الحد الأقصى للمبلغ هو 999,999,999.99 ج.م',
            'amount.regex'      => 'المبلغ يسمح بخانتين عشريتين فقط بحد أقصى 999,999,999.99',
            'category.required' => 'التصنيف مطلوب',
            'category.in'       => 'التصنيف غير صحيح',
            'date.required'     => 'التاريخ مطلوب',
            'date.date'         => 'التاريخ غير صحيح',
        ];
    }
}
